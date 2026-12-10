// Refresh of the local OpenStreetMap copy, one launch city at a time (D42).
import { LAUNCH_CITIES, type LaunchCityCode } from "@/config/cities";
import type { Db } from "@/server/db/types";
import { placeFromElement } from "./mapping";
import {
  buildOverpassQuery,
  fetchOverpassElements,
  PlacesUnavailableError,
} from "./overpass";
import {
  countPlaces,
  deleteStalePlaces,
  stalestCity,
  upsertPlaces,
  type StoredPlace,
} from "./store";

/** Area stored per city: this radius around `LAUNCH_CITIES[city]`. */
export const CITY_RADIUS_M = 6000;
/**
 * An answer with fewer places than this share of the city's current rows is treated
 * as partial (a lagging or truncated fallback instance) and refused.
 */
export const MIN_ANSWER_SHARE = 0.5;
/** `[timeout:…]` of the city query: a whole city is a heavy query. */
export const CITY_QUERY_TIMEOUT_S = 180;
/** One endpoint's attempt: the server timeout plus a margin for the transfer. */
const ATTEMPT_TIMEOUT_MS = 200_000;
/** Every endpoint together: below the 300 s function limit of the cron. */
const TOTAL_TIMEOUT_MS = 270_000;

export type RefreshDeps = {
  db: Db;
  /** Overpass endpoints, tried in order (see `overpassEndpoints`). */
  urls: readonly string[];
  fetch?: typeof fetch;
  now?: () => Date;
};

export type RefreshResult = { upserted: number; deleted: number };

/** Every intent's tags (the "surprise" union), named places, 6 km around the city. */
export function buildCityQuery(city: LaunchCityCode): string {
  const { lat, lng } = LAUNCH_CITIES[city];
  return buildOverpassQuery(
    lat,
    lng,
    CITY_RADIUS_M,
    "surprise",
    CITY_QUERY_TIMEOUT_S,
  );
}

/**
 * Downloads the city's places and stores them: every element is upserted, then the
 * city's rows that this run did not touch (places that left OpenStreetMap) are
 * deleted. A failed download (every endpoint failed, timed out or answered with an
 * error), an answer with zero places, or one with fewer places than half the city's
 * current rows (a partial answer) throws before any write, so a server failure never
 * wipes a city.
 */
export async function refreshCity(
  city: LaunchCityCode,
  deps: RefreshDeps,
): Promise<RefreshResult> {
  const elements = await fetchOverpassElements(buildCityQuery(city), {
    urls: deps.urls,
    fetch: deps.fetch,
    attemptTimeoutMs: ATTEMPT_TIMEOUT_MS,
    totalTimeoutMs: TOTAL_TIMEOUT_MS,
  });
  const places: StoredPlace[] = elements.flatMap((element) => {
    const place = placeFromElement(element);
    return place ? [{ ...place, city, tags: { ...place.tags } }] : [];
  });
  if (places.length === 0) {
    throw new PlacesUnavailableError("Overpass returned no places");
  }
  const current = await countPlaces(deps.db, city);
  if (places.length < current * MIN_ANSWER_SHARE) {
    throw new PlacesUnavailableError("Overpass answer looks partial");
  }

  const runAt = (deps.now ?? (() => new Date()))();
  const upserted = await upsertPlaces(deps.db, places, runAt);
  const deleted = await deleteStalePlaces(deps.db, city, runAt);
  return { upserted, deleted };
}

/** Refreshes the next launch city in the rotation (see `pickRefreshCity`). */
export async function refreshStalestCity(
  deps: RefreshDeps,
): Promise<RefreshResult & { city: LaunchCityCode }> {
  const city = await stalestCity(deps.db, (deps.now ?? (() => new Date()))());
  return { city, ...(await refreshCity(city, deps)) };
}
