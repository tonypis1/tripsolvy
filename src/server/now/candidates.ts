import { haversineKm, type LatLng } from "@/config/cities";
import type { PlaceCandidate } from "@/server/places/types";
import type { NowEnergy, NowGroup } from "./schema";
import type { WalkingPace } from "./walking";

/** At most this many candidates go to the AI (design §9). */
export const MAX_CANDIDATES = 12;
/** A candidate must stay open at least this long (design §9). */
export const MIN_OPEN_MINUTES = 45;

const BASE_RADIUS_M: Record<NowEnergy, number> = {
  low: 600,
  normal: 1200,
  high: 2000,
};
const SLOW_FACTOR = 0.7;

/** The widest search radius (high energy, no slow group or stroller). */
export const MAX_RADIUS_M = BASE_RADIUS_M.high;

/** Search radius in metres: by energy, × 0.7 (once) for a slow group or a stroller. */
export function radiusFor(
  energy: NowEnergy,
  group: NowGroup,
  stroller: boolean,
): number {
  const base = BASE_RADIUS_M[energy];
  return group === "slow" || stroller ? Math.round(base * SLOW_FACTOR) : base;
}

/** Walking pace for the walking-time estimate: a stroller wins over a slow group. */
export function paceFor(group: NowGroup, stroller: boolean): WalkingPace {
  if (stroller) return "stroller";
  return group === "slow" ? "slow" : "normal";
}

/**
 * The candidates the AI may choose from: open for at least `minOpenMinutes` more
 * (null = does not close), one per ID, nearest first, at most 12. OpenStreetMap has no
 * rating or price level, so the budget goes to the AI as a preference, not a filter.
 */
export function filterCandidates(
  all: PlaceCandidate[],
  origin: LatLng,
  minOpenMinutes = MIN_OPEN_MINUTES,
): PlaceCandidate[] {
  const seen = new Set<string>();
  const open: { place: PlaceCandidate; km: number }[] = [];
  for (const place of all) {
    if (seen.has(place.id)) continue;
    if (
      place.minutesUntilClose !== null &&
      place.minutesUntilClose < minOpenMinutes
    ) {
      continue;
    }
    seen.add(place.id);
    open.push({
      place,
      km: haversineKm(origin.lat, origin.lng, place.lat, place.lng),
    });
  }
  return open
    .sort((a, b) => a.km - b.km)
    .slice(0, MAX_CANDIDATES)
    .map(({ place }) => place);
}
