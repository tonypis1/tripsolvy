import { z } from "zod";
import { IDENTIFYING_USER_AGENT } from "@/server/user-agent";
import {
  candidatesFromPlaces,
  OsmElement,
  placeFromElement,
  type OsmPlace,
} from "./mapping";
import {
  tagsForIntent,
  type NowIntent,
  type PlaceCandidate,
  type PlacesProvider,
  type SearchNearbyArgs,
} from "./types";

export const DEFAULT_OVERPASS_URL = "https://overpass-api.de/api/interpreter";

/** Public Overpass instances, tried in this order after OVERPASS_URL (D42). */
export const OVERPASS_FALLBACK_URLS: readonly string[] = [
  DEFAULT_OVERPASS_URL,
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

/** The configured endpoint (if any) first, then the public ones, without repeats. */
export function overpassEndpoints(configured?: string): string[] {
  return [
    ...new Set([
      ...(configured ? [configured] : []),
      ...OVERPASS_FALLBACK_URLS,
    ]),
  ];
}

const CACHE_TTL_MS = 15 * 60_000;
const CACHE_MAX_ENTRIES = 500;
const REQUEST_TIMEOUT_MS = 10_000;

// `remark` carries Overpass runtime errors (e.g. a query timeout) next to a partial
// list of elements: such an answer must never be taken as complete.
const OverpassResponse = z.object({
  elements: z.array(z.unknown()),
  remark: z.string().optional(),
});

export class PlacesUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "PlacesUnavailableError";
  }
}

/** ≈ 100 m cell: coordinates rounded to 3 decimals. */
function roundCell(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * The Overpass QL query: named places of the intent's tags around the point.
 * `serverTimeoutS` is the `[timeout:…]` the server enforces.
 */
export function buildOverpassQuery(
  lat: number,
  lng: number,
  radiusM: number,
  intent: NowIntent,
  serverTimeoutS = 10,
): string {
  const around = `around:${Math.round(radiusM)},${lat},${lng}`;
  const statements = Object.entries(tagsForIntent(intent)).map(
    ([key, values]) =>
      `  nwr(${around})["name"]["${key}"~"^(${values.join("|")})$"];`,
  );
  return `[out:json][timeout:${serverTimeoutS}];\n(\n${statements.join("\n")}\n);\nout center tags;`;
}

export type OverpassFetchOptions = {
  /** Endpoints tried in order until one answers 200 with an Overpass JSON body. */
  urls: readonly string[];
  fetch?: typeof fetch;
  /** Abort one endpoint's attempt after this long, then try the next. */
  attemptTimeoutMs: number;
  /** Give up on every endpoint after this long in total (default: no total limit). */
  totalTimeoutMs?: number;
};

/**
 * Runs the query against the endpoints in order. A network error, a timeout, a
 * non-200 status, a body that is not Overpass JSON (the HTML error page) or a
 * runtime-error remark counts as a failure, and the next endpoint is tried. Throws
 * `PlacesUnavailableError` when every endpoint failed or the total time ran out.
 * Elements that do not have the expected shape are skipped.
 */
export async function fetchOverpassElements(
  query: string,
  options: OverpassFetchOptions,
): Promise<OsmElement[]> {
  const fetchImpl = options.fetch ?? fetch;
  const total =
    options.totalTimeoutMs === undefined
      ? undefined
      : AbortSignal.timeout(options.totalTimeoutMs);
  let lastError: unknown;

  for (const url of options.urls) {
    if (total?.aborted) break;
    const attempt = AbortSignal.timeout(options.attemptTimeoutMs);
    try {
      const response = await fetchImpl(url, {
        method: "POST",
        headers: {
          "user-agent": IDENTIFYING_USER_AGENT,
          "content-type": "application/x-www-form-urlencoded",
          accept: "application/json",
        },
        body: new URLSearchParams({ data: query }).toString(),
        signal: total ? AbortSignal.any([attempt, total]) : attempt,
      });
      if (response.status !== 200) {
        await response.body?.cancel().catch(() => {});
        throw new PlacesUnavailableError(
          `Overpass answered ${response.status}`,
        );
      }
      const body = OverpassResponse.safeParse(
        await response.json().catch(() => null),
      );
      if (!body.success) {
        throw new PlacesUnavailableError("Overpass answer not understood");
      }
      if (body.data.remark && /error/i.test(body.data.remark)) {
        throw new PlacesUnavailableError("Overpass reported a runtime error");
      }
      return body.data.elements.flatMap((raw) => {
        const element = OsmElement.safeParse(raw);
        return element.success ? [element.data] : [];
      });
    } catch (error) {
      lastError = error;
    }
  }

  throw new PlacesUnavailableError("Overpass request failed", {
    cause: lastError,
  });
}

/**
 * Places from OpenStreetMap through the Overpass API (D41, ODbL: the UI shows
 * "© OpenStreetMap contributors"). One query per search, sent to the endpoints in
 * order; raw elements are cached in memory for 15 min per (≈ 100 m cell, radius,
 * intent), and opening hours are evaluated at request time. Places whose hours are
 * missing (except outdoor ones) or not understood are dropped, as are places closed
 * now.
 */
export class OverpassPlacesProvider implements PlacesProvider {
  private readonly urls: readonly string[];
  private readonly fetchImpl: typeof fetch;
  private readonly clock: () => number;
  private readonly timeoutMs: number;
  private readonly cache = new Map<
    string,
    { expiresAt: number; places: OsmPlace[] }
  >();

  constructor(
    options: {
      /** One endpoint only (tests); `urls` wins when both are given. */
      url?: string;
      /** Endpoints tried in order (default: the public ones). */
      urls?: readonly string[];
      fetch?: typeof fetch;
      clock?: () => number;
      /** The whole search, every endpoint included (default 10 s). */
      timeoutMs?: number;
    } = {},
  ) {
    this.urls =
      options.urls ?? (options.url ? [options.url] : overpassEndpoints());
    this.fetchImpl = options.fetch ?? fetch;
    this.clock = options.clock ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  }

  async searchNearby(
    args: SearchNearbyArgs,
  ): Promise<{ candidates: PlaceCandidate[] }> {
    const places = await this.places(args);
    return {
      candidates: candidatesFromPlaces(
        places,
        args.intent,
        args.now,
        args.timeZone,
      ),
    };
  }

  private async places(args: SearchNearbyArgs): Promise<OsmPlace[]> {
    // The query uses the cell centre, so every point in a cell shares one answer.
    const lat = roundCell(args.lat);
    const lng = roundCell(args.lng);
    const radiusM = Math.round(args.radiusM);
    const key = `${lat},${lng},${radiusM},${args.intent}`;
    const now = this.clock();
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > now) return cached.places;

    const elements = await fetchOverpassElements(
      buildOverpassQuery(lat, lng, radiusM, args.intent),
      {
        urls: this.urls,
        fetch: this.fetchImpl,
        attemptTimeoutMs: this.timeoutMs,
        totalTimeoutMs: this.timeoutMs,
      },
    );
    const places = elements.flatMap((element) => {
      const place = placeFromElement(element);
      return place ? [place] : [];
    });
    this.cache.delete(key);
    this.cache.set(key, { expiresAt: now + CACHE_TTL_MS, places });
    // Map keeps insertion order: drop the oldest entries beyond the cap.
    for (const oldest of this.cache.keys()) {
      if (this.cache.size <= CACHE_MAX_ENTRIES) break;
      this.cache.delete(oldest);
    }
    return places;
  }
}
