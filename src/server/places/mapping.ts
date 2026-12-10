// OSM element → PlaceCandidate, shared by the live Overpass adapter and the local
// copy (D42), so both apply exactly the same intent filter and opening-hours rules.
import { z } from "zod";
import { minutesUntilClose, parseOsmHours } from "./osm-hours";
import {
  OUTDOOR_TYPES,
  tagsForIntent,
  type NowIntent,
  type PlaceCandidate,
} from "./types";

/** One element of an Overpass `out center tags` answer. */
export const OsmElement = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).optional(),
});
export type OsmElement = z.infer<typeof OsmElement>;

/** A named OSM place with a position: what both sources hold. */
export type OsmPlace = {
  /** "osm:node:123" | "osm:way:45" | "osm:relation:6" */
  id: string;
  name: string;
  lat: number;
  lng: number;
  tags: Readonly<Record<string, string>>;
};

/** The element as a place, or null without a name or a position. */
export function placeFromElement(element: OsmElement): OsmPlace | null {
  const tags = element.tags ?? {};
  const name = tags.name?.trim();
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  if (!name || lat === undefined || lng === undefined) return null;
  return { id: `osm:${element.type}:${element.id}`, name, lat, lng, tags };
}

/**
 * The place as a Now candidate for the intent, or null when it does not match the
 * intent, is closed now, has hours that are not understood, or has no hours and is
 * not an outdoor place (viewpoint, park, garden: kept as always open).
 */
export function candidateFromPlace(
  place: OsmPlace,
  intent: NowIntent,
  now: Date,
  timeZone: string,
): PlaceCandidate | null {
  const { tags } = place;
  const types = Object.entries(tagsForIntent(intent)).flatMap(
    ([key, values]) => {
      const value = tags[key];
      return value !== undefined && values.includes(value) ? [value] : [];
    },
  );
  if (types.length === 0) return null;

  let closesIn: number | null;
  const hours = tags.opening_hours;
  if (hours === undefined) {
    // Outdoor places usually have no hours: keep them as always open.
    if (!types.some((type) => OUTDOOR_TYPES.includes(type))) return null;
    closesIn = null;
  } else {
    const schedule = parseOsmHours(hours);
    if (!schedule) return null;
    const result = minutesUntilClose(schedule, now, timeZone);
    if (result === "closed") return null;
    closesIn = result;
  }

  return {
    id: place.id,
    name: place.name,
    lat: place.lat,
    lng: place.lng,
    types: [...new Set(types)],
    cuisine: tags.cuisine ?? null,
    minutesUntilClose: closesIn,
  };
}

/** Candidates for the intent, first occurrence of each ID kept. */
export function candidatesFromPlaces(
  places: Iterable<OsmPlace>,
  intent: NowIntent,
  now: Date,
  timeZone: string,
): PlaceCandidate[] {
  const seen = new Set<string>();
  const candidates: PlaceCandidate[] = [];
  for (const place of places) {
    if (seen.has(place.id)) continue;
    const candidate = candidateFromPlace(place, intent, now, timeZone);
    if (!candidate) continue;
    seen.add(candidate.id);
    candidates.push(candidate);
  }
  return candidates;
}
