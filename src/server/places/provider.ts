import "server-only";
import { serverEnv } from "@/env/server";
import { FakePlacesProvider } from "./fake";
import { OverpassPlacesProvider } from "./overpass";
import type { PlacesProvider } from "./types";

export type {
  NowIntent,
  PlaceCandidate,
  PlacesProvider,
  SearchNearbyArgs,
} from "./types";

// One instance per server process, so the in-memory Overpass cache is shared.
let instance: PlacesProvider | undefined;

/** The provider selected by PLACES_PROVIDER (OpenStreetMap on Vercel, D41). */
export function getPlacesProvider(): PlacesProvider {
  instance ??=
    serverEnv.PLACES_PROVIDER === "osm"
      ? new OverpassPlacesProvider({ url: serverEnv.OVERPASS_URL })
      : new FakePlacesProvider();
  return instance;
}
