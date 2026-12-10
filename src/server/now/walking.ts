import { haversineKm, type LatLng } from "@/config/cities";

export type { LatLng };

export type WalkingPace = "normal" | "slow" | "stroller";

// Streets are not straight lines: the crow-flies distance is stretched by this factor.
const DETOUR_FACTOR = 1.3;

const METRES_PER_MINUTE: Record<WalkingPace, number> = {
  normal: 80,
  slow: 60,
  stroller: 65,
};

/** Estimated walking time in whole minutes (rounded up). */
export function walkingMinutes(
  from: LatLng,
  to: LatLng,
  pace: WalkingPace,
): number {
  const metres = haversineKm(from.lat, from.lng, to.lat, to.lng) * 1000;
  return Math.ceil((metres * DETOUR_FACTOR) / METRES_PER_MINUTE[pace]);
}
