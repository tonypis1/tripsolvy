import { nearestLaunchCity, type CityCode, type LatLng } from "@/config/cities";

/**
 * Asks the browser for the position. Call it only after the user agreed in the location
 * explainer. Rejects when the browser has no location support or the user refuses.
 */
export function locatePoint(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("geolocation unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      reject,
      { timeout: 15_000, maximumAge: 60_000 },
    );
  });
}

/**
 * The position reduced to a launch city (or "other") on the device, for Check. The
 * coordinates never leave this function: they are not stored, not logged and not sent
 * anywhere.
 */
export async function locateCity(): Promise<CityCode> {
  const { lat, lng } = await locatePoint();
  return nearestLaunchCity(lat, lng);
}
