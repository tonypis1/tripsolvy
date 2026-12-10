import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  FALLBACK_NOW_DEFAULTS,
  NOW_DEFAULTS_KEY,
  parseNowDefaults,
  readStoredNowDefaults,
  writeStoredNowDefaults,
  type NowDefaults,
} from "@/lib/now-defaults";
import { requests, trips, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { activeTripNow, saveNowDefaults } from "@/server/trips/now-defaults";
import { resolveTrip } from "@/server/trips/service";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const T0 = new Date("2026-12-10T08:00:00Z");
const hours = (h: number) => new Date(T0.getTime() + h * 3_600_000);

const CHOICES: NowDefaults = {
  budget: "3",
  energy: "high",
  group: "friends",
  stroller: false,
  intent: "drink",
  hoursFree: 2,
  place: "gps",
};

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  };
}

describe("Now defaults (pure)", () => {
  it("accepts a full set of choices and an area as the place", () => {
    expect(parseNowDefaults(CHOICES)).toEqual(CHOICES);
    expect(parseNowDefaults({ ...CHOICES, place: "lisbon" })).toMatchObject({
      place: "lisbon",
    });
    expect(parseNowDefaults({ ...CHOICES, place: null })).toMatchObject({
      place: null,
    });
  });

  it("rejects anything else, including coordinates and 'other' as an area", () => {
    expect(parseNowDefaults(null)).toBeNull();
    expect(parseNowDefaults({ ...CHOICES, intent: "dance" })).toBeNull();
    expect(parseNowDefaults({ ...CHOICES, place: "other" })).toBeNull();
    expect(
      parseNowDefaults({ ...CHOICES, place: { lat: 38.7, lng: -9.1 } }),
    ).toBeNull();
    expect(parseNowDefaults({ ...CHOICES, lat: 38.7 })).toBeNull();
  });

  it("falls back to plain choices with no place", () => {
    expect(FALLBACK_NOW_DEFAULTS).toMatchObject({
      intent: "surprise",
      place: null,
      hoursFree: null,
    });
    expect(parseNowDefaults(FALLBACK_NOW_DEFAULTS)).toEqual(
      FALLBACK_NOW_DEFAULTS,
    );
  });

  it("keeps the anonymous choices in localStorage for one trip (72 h)", () => {
    const storage = memoryStorage();
    writeStoredNowDefaults(storage, CHOICES, T0);
    expect(JSON.parse(storage.map.get(NOW_DEFAULTS_KEY)!)).toEqual({
      defaults: CHOICES,
      savedAt: T0.toISOString(),
    });
    expect(readStoredNowDefaults(storage, hours(71))).toEqual(CHOICES);
    expect(readStoredNowDefaults(storage, hours(73))).toBeNull();
  });

  it("ignores broken or foreign storage values and storage that throws", () => {
    const storage = memoryStorage();
    expect(readStoredNowDefaults(storage, T0)).toBeNull();
    storage.map.set(NOW_DEFAULTS_KEY, "{not json");
    expect(readStoredNowDefaults(storage, T0)).toBeNull();
    storage.map.set(
      NOW_DEFAULTS_KEY,
      JSON.stringify({ defaults: { intent: "dance" }, savedAt: T0 }),
    );
    expect(readStoredNowDefaults(storage, T0)).toBeNull();
    const throwing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readStoredNowDefaults(throwing, T0)).toBeNull();
    expect(() => writeStoredNowDefaults(throwing, CHOICES, T0)).not.toThrow();
  });
});

describe("Now defaults per trip (PGlite)", () => {
  let db: Db;
  let userId: string;
  let otherId: string;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${users} cascade`);
    const [user, other] = await db
      .insert(users)
      .values([
        { clerkUserId: "now_defaults", locale: "en" },
        { clerkUserId: "now_defaults_other", locale: "en" },
      ])
      .returning();
    userId = user!.id;
    otherId = other!.id;
  });

  async function nowRequest(owner: string, tripId: string) {
    const [row] = await db
      .insert(requests)
      .values({
        userId: owner,
        tripId,
        kind: "now",
        cityCode: "lisbon",
        inputSummary: { city: "lisbon" },
        status: "completed",
        grantSource: "free",
      })
      .returning();
    return row!.id;
  }

  it("has no trip, so no defaults, at first", async () => {
    expect(await activeTripNow({ userId }, T0, db)).toBeNull();
  });

  it("stores the choices on the trip of the user's request and reads them back", async () => {
    const tripId = await resolveTrip({ userId }, "lisbon", T0, db);
    const requestId = await nowRequest(userId, tripId);
    expect(await activeTripNow({ userId }, T0, db)).toEqual({
      city: "lisbon",
      nowDefaults: null,
    });

    expect(await saveNowDefaults(userId, requestId, CHOICES, db)).toBe(true);
    expect(await activeTripNow({ userId }, hours(1), db)).toEqual({
      city: "lisbon",
      nowDefaults: CHOICES,
    });
  });

  it("never writes on another user's trip", async () => {
    const tripId = await resolveTrip({ userId }, "lisbon", T0, db);
    const requestId = await nowRequest(userId, tripId);
    expect(await saveNowDefaults(otherId, requestId, CHOICES, db)).toBe(false);
    const [trip] = await db.select().from(trips);
    expect(trip!.nowDefaults).toBeNull();
  });

  it("forgets the defaults with the trip: a new trip starts without them", async () => {
    const tripId = await resolveTrip({ userId }, "lisbon", T0, db);
    await saveNowDefaults(
      userId,
      await nowRequest(userId, tripId),
      CHOICES,
      db,
    );
    expect(await activeTripNow({ userId }, hours(73), db)).toBeNull();
    await resolveTrip({ userId }, "paris", hours(74), db);
    expect(await activeTripNow({ userId }, hours(74), db)).toEqual({
      city: "paris",
      nowDefaults: null,
    });
  });

  it("reads a stored value that no longer parses as no defaults", async () => {
    const tripId = await resolveTrip({ userId }, "rome", T0, db);
    await db.execute(
      sql`update trips set now_defaults = '{"intent":"dance"}'::jsonb where id = ${tripId}::uuid`,
    );
    expect(await activeTripNow({ userId }, T0, db)).toEqual({
      city: "rome",
      nowDefaults: null,
    });
  });
});
