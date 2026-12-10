// Place types shared by the providers. Kept free of env imports so adapters, fakes
// and tests can use them without loading server configuration.

export type NowIntent = "eat" | "drink" | "see" | "surprise";

export type PlaceCandidate = {
  /** "osm:node:123" | "osm:way:45" | "osm:relation:6" */
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** OSM tag values, e.g. "restaurant", "cafe", "museum", "viewpoint". */
  types: string[];
  cuisine: string | null;
  /** null = open around the clock, or an outdoor place without hours. */
  minutesUntilClose: number | null;
};

export type SearchNearbyArgs = {
  lat: number;
  lng: number;
  radiusM: number;
  intent: NowIntent;
  now: Date;
  timeZone: string;
};

export interface PlacesProvider {
  /** Places open now around the point. Throws when the source is unavailable. */
  searchNearby(
    args: SearchNearbyArgs,
  ): Promise<{ candidates: PlaceCandidate[] }>;
}

/** OSM tags each intent searches, as key → accepted values. */
export const INTENT_TAGS: Record<
  Exclude<NowIntent, "surprise">,
  Record<string, readonly string[]>
> = {
  eat: { amenity: ["restaurant", "fast_food", "cafe"] },
  drink: { amenity: ["bar", "pub", "cafe", "biergarten", "ice_cream"] },
  see: {
    tourism: ["museum", "gallery", "attraction", "viewpoint"],
    historic: ["monument", "castle", "ruins"],
    leisure: ["park", "garden"],
  },
};

/** The tags for an intent; "surprise" is the union of all the others. */
export function tagsForIntent(
  intent: NowIntent,
): Record<string, readonly string[]> {
  if (intent !== "surprise") return INTENT_TAGS[intent];
  const union: Record<string, string[]> = {};
  for (const tags of Object.values(INTENT_TAGS)) {
    for (const [key, values] of Object.entries(tags)) {
      union[key] = [...new Set([...(union[key] ?? []), ...values])];
    }
  }
  return union;
}

/** Outdoor places kept without an `opening_hours` tag. */
export const OUTDOOR_TYPES: readonly string[] = ["viewpoint", "park", "garden"];
