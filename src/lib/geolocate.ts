import { nearestLaunchCity, type CityCode } from "@/config/cities";

/**
 * Asks the browser for the position and reduces it to a launch city (or "other") on the
 * device. The coordinates never leave this function: they are not stored, not logged and
 * not sent anywhere. Call it only after the user agreed in the location explainer.
 * Rejects when the browser has no location support or the user refuses.
 */
export function locateCity(): Promise<CityCode> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("geolocation unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve(nearestLaunchCity(coords.latitude, coords.longitude)),
      reject,
      { timeout: 15_000, maximumAge: 60_000 },
    );
  });
}
