// Places of the launch cities from the local OpenStreetMap copy (D42).
import {
  haversineKm,
  nearestLaunchCity,
  type LaunchCityCode,
} from "@/config/cities";
import type { Db } from "@/server/db/types";
import { candidatesFromPlaces } from "./mapping";
import { hasPlaces, placesInBox } from "./store";
import type { PlaceCandidate, PlacesProvider, SearchNearbyArgs } from "./types";

const METRES_PER_DEGREE_LAT = 111_320;

/**
 * Reads the nearest launch city's rows inside the bounding box of the radius, keeps
 * those within the radius (haversine) and maps them with the same intent and hours
 * rules as the Overpass adapter. A point outside every launch city has no rows here
 * and gets no candidates: the composite provider sends it to Overpass instead.
 */
export class LocalPlacesProvider implements PlacesProvider {
  private readonly getDb: () => Promise<Db>;

  constructor(options: { getDb: () => Promise<Db> }) {
    this.getDb = options.getDb;
  }

  /** True once the city has rows (its first refresh succeeded). */
  async hasCity(city: LaunchCityCode): Promise<boolean> {
    return hasPlaces(await this.getDb(), city);
  }

  async searchNearby(
    args: SearchNearbyArgs,
  ): Promise<{ candidates: PlaceCandidate[] }> {
    const city = nearestLaunchCity(args.lat, args.lng);
    if (city === "other") return { candidates: [] };

    const dLat = args.radiusM / METRES_PER_DEGREE_LAT;
    const dLng =
      args.radiusM /
      (METRES_PER_DEGREE_LAT * Math.cos((args.lat * Math.PI) / 180));
    const rows = await placesInBox(await this.getDb(), city, {
      south: args.lat - dLat,
      north: args.lat + dLat,
      west: args.lng - dLng,
      east: args.lng + dLng,
    });
    const radiusKm = args.radiusM / 1000;
    const inside = rows.filter(
      (row) => haversineKm(args.lat, args.lng, row.lat, row.lng) <= radiusKm,
    );
    return {
      candidates: candidatesFromPlaces(
        inside,
        args.intent,
        args.now,
        args.timeZone,
      ),
    };
  }
}
