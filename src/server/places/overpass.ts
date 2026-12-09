import { z } from "zod";
import { IDENTIFYING_USER_AGENT } from "@/server/user-agent";
import { minutesUntilClose, parseOsmHours } from "./osm-hours";
import {
  OUTDOOR_TYPES,
  tagsForIntent,
  type NowIntent,
  type PlaceCandidate,
  type PlacesProvider,
  type SearchNearbyArgs,
} from "./types";

export const DEFAULT_OVERPASS_URL = "https://overpass-api.de/api/interpreter";

const CACHE_TTL_MS = 15 * 60_000;
const CACHE_MAX_ENTRIES = 500;
const REQUEST_TIMEOUT_MS = 10_000;

const Element = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).optional(),
});
type Element = z.infer<typeof Element>;

const OverpassResponse = z.object({ elements: z.array(z.unknown()) });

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

/** The Overpass QL query: named places of the intent's tags around the point. */
export function buildOverpassQuery(
  lat: number,
  lng: number,
  radiusM: number,
  intent: NowIntent,
): string {
  const around = `around:${Math.round(radiusM)},${lat},${lng}`;
  const statements = Object.entries(tagsForIntent(intent)).map(
    ([key, values]) =>
      `  nwr(${around})["name"]["${key}"~"^(${values.join("|")})$"];`,
  );
  return `[out:json][timeout:10];\n(\n${statements.join("\n")}\n);\nout center tags;`;
}

function toCandidate(
  element: Element,
  intent: NowIntent,
  now: Date,
  timeZone: string,
): PlaceCandidate | null {
  const tags = element.tags ?? {};
  const name = tags.name?.trim();
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  if (!name || lat === undefined || lng === undefined) return null;

  const types = Object.entries(tagsForIntent(intent)).flatMap(
    ([key, values]) => {
      const value = tags[key];
      return value !== undefined && values.includes(value) ? [value] : [];
    },
  );
  if (types.length === 0) return null;

  let closesIn: number | null;
  const hours = tags.opening_hours;
  if (hours === undefined) {
    // Outdoor places usually have no hours: keep them as always open.
    if (!types.some((type) => OUTDOOR_TYPES.includes(type))) return null;
    closesIn = null;
  } else {
    const schedule = parseOsmHours(hours);
    if (!schedule) return null;
    const result = minutesUntilClose(schedule, now, timeZone);
    if (result === "closed") return null;
    closesIn = result;
  }

  return {
    id: `osm:${element.type}:${element.id}`,
    name,
    lat,
    lng,
    types: [...new Set(types)],
    cuisine: tags.cuisine ?? null,
    minutesUntilClose: closesIn,
  };
}

/**
 * Places from OpenStreetMap through the Overpass API (D41, ODbL: the UI shows
 * "© OpenStreetMap contributors"). One POST per search; raw elements are cached in
 * memory for 15 min per (≈ 100 m cell, radius, intent), and opening hours are
 * evaluated at request time. Places whose hours are missing (except outdoor ones)
 * or not understood are dropped, as are places closed now.
 */
export class OverpassPlacesProvider implements PlacesProvider {
  private readonly url: string;
  private readonly fetchImpl: typeof fetch;
  private readonly clock: () => number;
  private readonly cache = new Map<
    string,
    { expiresAt: number; elements: Element[] }
  >();

  constructor(
    options: {
      url?: string;
      fetch?: typeof fetch;
      clock?: () => number;
    } = {},
  ) {
    this.url = options.url ?? DEFAULT_OVERPASS_URL;
    this.fetchImpl = options.fetch ?? fetch;
    this.clock = options.clock ?? Date.now;
  }

  async searchNearby(
    args: SearchNearbyArgs,
  ): Promise<{ candidates: PlaceCandidate[] }> {
    const elements = await this.elements(args);
    const seen = new Set<string>();
    const candidates: PlaceCandidate[] = [];
    for (const element of elements) {
      const candidate = toCandidate(
        element,
        args.intent,
        args.now,
        args.timeZone,
      );
      if (!candidate || seen.has(candidate.id)) continue;
      seen.add(candidate.id);
      candidates.push(candidate);
    }
    return { candidates };
  }

  private async elements(args: SearchNearbyArgs): Promise<Element[]> {
    // The query uses the cell centre, so every point in a cell shares one answer.
    const lat = roundCell(args.lat);
    const lng = roundCell(args.lng);
    const radiusM = Math.round(args.radiusM);
    const key = `${lat},${lng},${radiusM},${args.intent}`;
    const now = this.clock();
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > now) return cached.elements;

    const elements = await this.fetchElements(
      buildOverpassQuery(lat, lng, radiusM, args.intent),
    );
    this.cache.delete(key);
    this.cache.set(key, { expiresAt: now + CACHE_TTL_MS, elements });
    // Map keeps insertion order: drop the oldest entries beyond the cap.
    for (const oldest of this.cache.keys()) {
      if (this.cache.size <= CACHE_MAX_ENTRIES) break;
      this.cache.delete(oldest);
    }
    return elements;
  }

  private async fetchElements(query: string): Promise<Element[]> {
    let response: Response;
    try {
      response = await this.fetchImpl(this.url, {
        method: "POST",
        headers: {
          "user-agent": IDENTIFYING_USER_AGENT,
          "content-type": "application/x-www-form-urlencoded",
          accept: "application/json",
        },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new PlacesUnavailableError("Overpass request failed", {
        cause: error,
      });
    }
    if (response.status !== 200) {
      throw new PlacesUnavailableError(`Overpass answered ${response.status}`);
    }
    const body = OverpassResponse.safeParse(
      await response.json().catch(() => null),
    );
    if (!body.success) {
      throw new PlacesUnavailableError("Overpass answer not understood");
    }
    return body.data.elements.flatMap((raw) => {
      const element = Element.safeParse(raw);
      return element.success ? [element.data] : [];
    });
  }
}
