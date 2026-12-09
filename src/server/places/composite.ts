// The "osm" places provider (D42): the local copy for the launch cities, live
// Overpass elsewhere.
import { nearestLaunchCity, type LaunchCityCode } from "@/config/cities";
import type { LocalPlacesProvider } from "./local";
import type { PlaceCandidate, PlacesProvider, SearchNearbyArgs } from "./types";

/**
 * A point in a launch city reads the local copy; a point in `other` asks the live
 * provider (Overpass, short timeout). A launch city with no rows yet (before its
 * first refresh) also falls back to the live provider.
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
    if (city !== "other" && (await this.hasRows(city))) {
      return this.local.searchNearby(args);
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
