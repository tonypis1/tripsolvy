import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { osmPlaces } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  cityRefreshStats,
  deleteStalePlaces,
  hasPlaces,
  placesInBox,
  stalestCity,
  upsertPlaces,
  type StoredPlace,
} from "@/server/places/store";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const place = (
  id: number,
  overrides: Partial<StoredPlace> = {},
): StoredPlace => ({
  id: `osm:node:${id}`,
  city: "lisbon",
  lat: 38.72,
  lng: -9.14,
  name: `Place ${id}`,
  tags: { amenity: "cafe", opening_hours: "Mo-Su 08:00-20:00" },
  ...overrides,
});

const T1 = new Date("2026-12-01T03:30:00.000Z");
const T2 = new Date("2026-12-02T03:30:00.000Z");

async function pgErrorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause;
    return cause?.code ?? (error as { code?: string }).code ?? "unknown";
  }
  return "no error";
}

describe("osm_places store", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${osmPlaces}`);
  });

  it("accepts only launch city codes", async () => {
    expect(
      await pgErrorCode(
        db.insert(osmPlaces).values({
          id: "osm:node:1",
          city: "other" as never,
          lat: 1,
          lng: 1,
          name: "X",
          tags: {},
          refreshedAt: T1,
        }),
      ),
    ).toBe("23514");
  });

  it("upserts in batches of at most 500 and updates existing rows", async () => {
    const many = Array.from({ length: 1203 }, (_, i) => place(i));
    expect(await upsertPlaces(db, many, T1)).toBe(1203);
    const renamed = [place(7, { name: "Renamed", lat: 38.73 })];
    expect(await upsertPlaces(db, renamed, T2)).toBe(1);
    const rows = await db
      .select()
      .from(osmPlaces)
      .where(sql`${osmPlaces.id} = 'osm:node:7'`);
    expect(rows[0]).toMatchObject({
      name: "Renamed",
      lat: 38.73,
      refreshedAt: T2,
    });
    const [count] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(osmPlaces);
    expect(count?.n).toBe(1203);
  });

  it("collapses duplicate ids within one upsert", async () => {
    expect(
      await upsertPlaces(db, [place(1), place(1, { name: "Second" })], T1),
    ).toBe(1);
  });

  it("deletes only the city's rows refreshed before the cutoff", async () => {
    await upsertPlaces(db, [place(1), place(2)], T1);
    await upsertPlaces(db, [place(3, { city: "rome" })], T1);
    await upsertPlaces(db, [place(2)], T2);
    expect(await deleteStalePlaces(db, "lisbon", T2)).toBe(1);
    const ids = (await db.select({ id: osmPlaces.id }).from(osmPlaces))
      .map((row) => row.id)
      .sort();
    expect(ids).toEqual(["osm:node:2", "osm:node:3"]);
  });

  it("reads one city's rows inside a bounding box", async () => {
    await upsertPlaces(
      db,
      [
        place(1, { lat: 38.72, lng: -9.14 }),
        place(2, { lat: 38.8, lng: -9.14 }),
        place(3, { lat: 38.72, lng: -9.3 }),
        place(4, { city: "rome", lat: 38.72, lng: -9.14 }),
      ],
      T1,
    );
    const rows = await placesInBox(db, "lisbon", {
      south: 38.7,
      north: 38.75,
      west: -9.2,
      east: -9.1,
    });
    expect(rows).toEqual([place(1)]);
    expect(await hasPlaces(db, "lisbon")).toBe(true);
    expect(await hasPlaces(db, "paris")).toBe(false);
  });

  it("picks a never-refreshed city first, then the stalest one", async () => {
    // Nothing yet: the first launch city in order.
    expect(await stalestCity(db)).toBe("rome");
    const at = (day: number) => new Date(`2026-12-0${day}T03:30:00.000Z`);
    await upsertPlaces(db, [place(1, { city: "rome" })], at(5));
    await upsertPlaces(db, [place(2, { city: "paris" })], at(2));
    await upsertPlaces(db, [place(3, { city: "barcelona" })], at(4));
    await upsertPlaces(db, [place(4, { city: "lisbon" })], at(3));
    expect(await stalestCity(db)).toBe("amsterdam");
    await upsertPlaces(db, [place(5, { city: "amsterdam" })], at(6));
    expect(await stalestCity(db)).toBe("paris");
    // The newest row of a city counts, not its oldest.
    await upsertPlaces(db, [place(6, { city: "paris" })], at(7));
    expect(await stalestCity(db)).toBe("lisbon");
  });

  it("reports rows and the last refresh per launch city", async () => {
    await upsertPlaces(db, [place(1), place(2)], T1);
    await upsertPlaces(db, [place(3)], T2);
    const stats = await cityRefreshStats(db);
    expect(stats).toHaveLength(5);
    expect(stats.find((s) => s.city === "lisbon")).toEqual({
      city: "lisbon",
      rows: 3,
      lastRefreshedAt: T2,
    });
    expect(stats.find((s) => s.city === "rome")).toEqual({
      city: "rome",
      rows: 0,
      lastRefreshedAt: null,
    });
  });
});
