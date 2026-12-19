// Storage of the local OpenStreetMap copy (D42). Neon over HTTP has no interactive
// transactions: every write below is one statement, and the refresh order (upsert
// first, delete the leftovers last) never leaves a city empty if a step fails.
import { and, between, count, eq, lt, max, sql } from "drizzle-orm";
import { LAUNCH_CITY_CODES, type LaunchCityCode } from "@/config/cities";
import { osmPlaces } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import type { OsmPlace } from "./mapping";

/** The only OSM tags stored: the ones the place mapping reads. */
export const OSM_PLACE_TAG_KEYS = [
  "amenity",
  "tourism",
  "historic",
  "leisure",
  "cuisine",
  "opening_hours",
] as const;

/** Rows per `insert … on conflict do update` statement. */
export const UPSERT_BATCH_SIZE = 500;

export type StoredPlace = OsmPlace & {
  city: LaunchCityCode;
  tags: Record<string, string>;
};

export type BoundingBox = {
  south: number;
  north: number;
  west: number;
  east: number;
};

/** Keeps only the stored tag keys. */
export function storedTags(
  tags: Readonly<Record<string, string>>,
): Record<string, string> {
  const kept: Record<string, string> = {};
  for (const key of OSM_PLACE_TAG_KEYS) {
    const value = tags[key];
    if (value !== undefined) kept[key] = value;
  }
  return kept;
}

/**
 * Inserts or updates the places, `refreshed_at = refreshedAt`, in batches of at most
 * 500 rows. Duplicate IDs are collapsed first (the last one wins): Postgres refuses
 * to update the same row twice in one statement. Returns the number of distinct IDs.
 */
export async function upsertPlaces(
  db: Db,
  places: readonly StoredPlace[],
  refreshedAt: Date,
): Promise<number> {
  const unique = [
    ...new Map(places.map((place) => [place.id, place])).values(),
  ];
  for (let start = 0; start < unique.length; start += UPSERT_BATCH_SIZE) {
    const batch = unique.slice(start, start + UPSERT_BATCH_SIZE);
    await db
      .insert(osmPlaces)
      .values(
        batch.map((place) => ({
          id: place.id,
          city: place.city,
          lat: place.lat,
          lng: place.lng,
          name: place.name,
          tags: storedTags(place.tags),
          refreshedAt,
        })),
      )
      .onConflictDoUpdate({
        target: osmPlaces.id,
        set: {
          city: sql`excluded.city`,
          lat: sql`excluded.lat`,
          lng: sql`excluded.lng`,
          name: sql`excluded.name`,
          tags: sql`excluded.tags`,
          refreshedAt: sql`excluded.refreshed_at`,
        },
      });
  }
  return unique.length;
}

/** Deletes the city's rows refreshed before `before`. Returns how many. */
export async function deleteStalePlaces(
  db: Db,
  city: LaunchCityCode,
  before: Date,
): Promise<number> {
  const deleted = await db
    .delete(osmPlaces)
    .where(and(eq(osmPlaces.city, city), lt(osmPlaces.refreshedAt, before)))
    .returning({ id: osmPlaces.id });
  return deleted.length;
}

/** The city's places inside the box (uses the `(city, lat)` index). */
export async function placesInBox(
  db: Db,
  city: LaunchCityCode,
  box: BoundingBox,
): Promise<StoredPlace[]> {
  const rows = await db
    .select({
      id: osmPlaces.id,
      city: osmPlaces.city,
      lat: osmPlaces.lat,
      lng: osmPlaces.lng,
      name: osmPlaces.name,
      tags: osmPlaces.tags,
    })
    .from(osmPlaces)
    .where(
      and(
        eq(osmPlaces.city, city),
        between(osmPlaces.lat, box.south, box.north),
        between(osmPlaces.lng, box.west, box.east),
      ),
    );
  return rows;
}

/** True once the city has at least one row. */
export async function hasPlaces(
  db: Db,
  city: LaunchCityCode,
): Promise<boolean> {
  const rows = await db
    .select({ id: osmPlaces.id })
    .from(osmPlaces)
    .where(eq(osmPlaces.city, city))
    .limit(1);
  return rows.length > 0;
}

/** How many rows the city has. */
export async function countPlaces(
  db: Db,
  city: LaunchCityCode,
): Promise<number> {
  const [row] = await db
    .select({ rows: count() })
    .from(osmPlaces)
    .where(eq(osmPlaces.city, city));
  return row?.rows ?? 0;
}

export type CityRefreshStats = {
  city: LaunchCityCode;
  rows: number;
  lastRefreshedAt: Date | null;
};

/** Rows and newest `refreshed_at` for every launch city, in launch-city order. */
export async function cityRefreshStats(db: Db): Promise<CityRefreshStats[]> {
  const rows = await db
    .select({
      city: osmPlaces.city,
      rows: count(),
      last: max(osmPlaces.refreshedAt),
    })
    .from(osmPlaces)
    .groupBy(osmPlaces.city);
  const byCity = new Map(rows.map((row) => [row.city, row]));
  return LAUNCH_CITY_CODES.map((city) => {
    const row = byCity.get(city);
    return {
      city,
      rows: row?.rows ?? 0,
      lastRefreshedAt: row?.last ?? null,
    };
  });
}

/**
 * A city not refreshed for longer than this is overdue: the healthy rotation (one city
 * a day, seven cities) refreshes each one every seven days, plus a margin for the cron's
 * start time inside its hour.
 */
export const REFRESH_OVERDUE_MS = 8 * 86_400_000;
const DAY_MS = 86_400_000;

/**
 * The launch city to refresh next, from the stats alone (no record of failed attempts,
 * so no extra table). Cities are ordered stalest first (never-refreshed first, in
 * launch-city order). When none is overdue, the stalest is picked. When some are
 * overdue, the pick rotates among them by calendar day: a city whose refresh keeps
 * failing stays overdue, but it no longer pins the rotation, because on the other days
 * the other overdue cities get their turn (and every city becomes overdue after
 * `REFRESH_OVERDUE_MS`).
 */
export function pickRefreshCity(
  stats: readonly CityRefreshStats[],
  now: Date,
): LaunchCityCode {
  const age = (entry: CityRefreshStats) =>
    entry.lastRefreshedAt === null
      ? Number.POSITIVE_INFINITY
      : now.getTime() - entry.lastRefreshedAt.getTime();
  // Array.prototype.sort is stable: ties keep launch-city order.
  const order = [...stats].sort((a, b) =>
    age(a) === age(b) ? 0 : age(a) > age(b) ? -1 : 1,
  );
  const overdue = order.filter((entry) => age(entry) > REFRESH_OVERDUE_MS);
  if (overdue.length === 0) return order[0]!.city;
  const day = Math.floor(now.getTime() / DAY_MS);
  return overdue[day % overdue.length]!.city;
}

/** `pickRefreshCity` over the stored stats. */
export async function stalestCity(
  db: Db,
  now: Date = new Date(),
): Promise<LaunchCityCode> {
  return pickRefreshCity(await cityRefreshStats(db), now);
}
