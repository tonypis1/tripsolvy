// Launch cities (source of truth for city codes). "other" is the catch-all for
// everything outside a launch city; the waitlist uses the same list.
export const CITY_CODES = [
  "rome",
  "paris",
  "barcelona",
  "lisbon",
  "amsterdam",
  "other",
] as const;

export type CityCode = (typeof CITY_CODES)[number];

/** A launch city: every city code except the catch-all "other". */
export type LaunchCityCode = Exclude<CityCode, "other">;

export const LAUNCH_CITIES: Record<
  LaunchCityCode,
  { lat: number; lng: number; timeZone: string }
> = {
  rome: { lat: 41.9028, lng: 12.4964, timeZone: "Europe/Rome" },
  paris: { lat: 48.8566, lng: 2.3522, timeZone: "Europe/Paris" },
  barcelona: { lat: 41.3874, lng: 2.1686, timeZone: "Europe/Madrid" },
  lisbon: { lat: 38.7223, lng: -9.1393, timeZone: "Europe/Lisbon" },
  amsterdam: { lat: 52.3676, lng: 4.9041, timeZone: "Europe/Amsterdam" },
};

/** The launch city codes, in a fixed order (rome first). */
export const LAUNCH_CITY_CODES = CITY_CODES.filter(
  (code): code is LaunchCityCode => code !== "other",
);

/** A point farther than this from every launch city belongs to "other". */
export const LAUNCH_CITY_RADIUS_KM = 50;

export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_KM = 6371;

/** Great-circle distance between two points, in kilometres. */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

/** The launch city within 50 km of the point (nearest wins), else "other". */
export function nearestLaunchCity(lat: number, lng: number): CityCode {
  let best: CityCode = "other";
  let bestKm = LAUNCH_CITY_RADIUS_KM;
  for (const [code, city] of Object.entries(LAUNCH_CITIES)) {
    const km = haversineKm(lat, lng, city.lat, city.lng);
    if (km <= bestKm) {
      best = code as CityCode;
      bestKm = km;
    }
  }
  return best;
}
