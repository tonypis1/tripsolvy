// The "osm" places provider (D42): the local copy for the launch cities, live
// Overpass elsewhere.
import {
  haversineKm,
  LAUNCH_CITIES,
  nearestLaunchCity,
  type LaunchCityCode,
} from "@/config/cities";
import { logWarn } from "@/server/log";
import type { LocalPlacesProvider } from "./local";
import { CITY_RADIUS_M } from "./refresh";
import type { PlaceCandidate, PlacesProvider, SearchNearbyArgs } from "./types";

/**
 * A point in a launch city reads the local copy; a point in `other` asks the live
 * provider (Overpass, short timeout). A launch city with no rows yet (before its
 * first refresh) also falls back to the live provider, and so does a search
 * circle that reaches past the stored area (the outskirts of a launch city). A
 * database error on the local copy (a Neon hiccup, or migration 0004 not applied yet)
 * is logged as a warning and the live provider answers instead.
 */
export class CompositePlacesProvider implements PlacesProvider {
  private readonly local: Pick<LocalPlacesProvider, "hasCity" | "searchNearby">;
  private readonly live: PlacesProvider;
  // Rows are never wiped once a city is refreshed, so "has rows" is cached for good.
  private readonly citiesWithRows = new Set<LaunchCityCode>();

  constructor(options: {
    local: Pick<LocalPlacesProvider, "hasCity" | "searchNearby">;
    live: PlacesProvider;
  }) {
    this.local = options.local;
    this.live = options.live;
  }

  async searchNearby(
    args: SearchNearbyArgs,
  ): Promise<{ candidates: PlaceCandidate[] }> {
    const city = nearestLaunchCity(args.lat, args.lng);
    if (city !== "other" && insideStoredArea(city, args)) {
      try {
        if (await this.hasRows(city))
          return await this.local.searchNearby(args);
      } catch (error) {
        logWarn("places", "local copy failed, using Overpass", error);
      }
    }
    return this.live.searchNearby(args);
  }

  private async hasRows(city: LaunchCityCode): Promise<boolean> {
    if (this.citiesWithRows.has(city)) return true;
    const has = await this.local.hasCity(city);
    if (has) this.citiesWithRows.add(city);
    return has;
  }
}

/** True when the whole search circle lies inside the city's stored 6 km circle. */
function insideStoredArea(
  city: LaunchCityCode,
  args: SearchNearbyArgs,
): boolean {
  const centre = LAUNCH_CITIES[city];
  const fromCentreM =
    haversineKm(args.lat, args.lng, centre.lat, centre.lng) * 1000;
  return fromCentreM + args.radiusM <= CITY_RADIUS_M;
}
