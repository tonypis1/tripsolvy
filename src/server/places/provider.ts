import "server-only";
import { serverEnv } from "@/env/server";
import { getDb } from "@/server/db/client";
import { CompositePlacesProvider } from "./composite";
import { FakePlacesProvider } from "./fake";
import { LocalPlacesProvider } from "./local";
import { OverpassPlacesProvider, overpassEndpoints } from "./overpass";
import type { PlacesProvider } from "./types";

export type {
  NowIntent,
  PlaceCandidate,
  PlacesProvider,
  SearchNearbyArgs,
} from "./types";

/** Live Overpass, used only outside the launch cities: a short total timeout. */
const LIVE_TIMEOUT_MS = 8_000;

// One instance per server process, so the in-memory Overpass cache is shared.
let instance: PlacesProvider | undefined;

/**
 * The provider selected by PLACES_PROVIDER. "osm" (on Vercel): the launch cities
 * read the local OpenStreetMap copy in the database, other places ask Overpass live
 * (D41, D42).
 */
export function getPlacesProvider(): PlacesProvider {
  instance ??=
    serverEnv.PLACES_PROVIDER === "osm"
      ? new CompositePlacesProvider({
          local: new LocalPlacesProvider({ getDb }),
          live: new OverpassPlacesProvider({
            urls: overpassEndpoints(serverEnv.OVERPASS_URL),
            timeoutMs: LIVE_TIMEOUT_MS,
          }),
        })
      : new FakePlacesProvider();
  return instance;
}
