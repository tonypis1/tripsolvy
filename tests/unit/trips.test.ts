import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { trips, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { resolveTrip } from "@/server/trips/service";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const T0 = new Date("2026-12-10T08:00:00Z");
const hours = (h: number) => new Date(T0.getTime() + h * 3_600_000);

describe("resolveTrip (PGlite)", () => {
  let db: Db;
  let userId: string;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${users} cascade`);
    const [user] = await db
      .insert(users)
      .values({ clerkUserId: "trip_user", locale: "en" })
      .returning();
    userId = user!.id;
  });

  it("same city within 72 h → same trip, and the last request time moves", async () => {
    const first = await resolveTrip({ userId }, "rome", T0, db);
    const second = await resolveTrip({ userId }, "rome", hours(70), db);
    // 70 h after the previous request, not after the start.
    const third = await resolveTrip({ userId }, "rome", hours(130), db);
    expect(second).toBe(first);
    expect(third).toBe(first);
    const rows = await db.select().from(trips);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.lastRequestAt).toEqual(hours(130));
  });

  it("after 73 h without requests → new trip", async () => {
    const first = await resolveTrip({ userId }, "rome", T0, db);
    const second = await resolveTrip({ userId }, "rome", hours(73), db);
    expect(second).not.toBe(first);
    expect(await db.select().from(trips)).toHaveLength(2);
  });

  it("another city → new trip, and going back starts another one", async () => {
    const rome = await resolveTrip({ userId }, "rome", T0, db);
    const paris = await resolveTrip({ userId }, "paris", hours(1), db);
    const romeAgain = await resolveTrip({ userId }, "rome", hours(2), db);
    expect(paris).not.toBe(rome);
    expect(romeAgain).not.toBe(rome);
    expect(romeAgain).not.toBe(paris);
    const [row] = await db
      .select()
      .from(trips)
      .where(sql`id = ${paris}`);
    expect(row).toMatchObject({ userId, anonId: null, cityCode: "paris" });
  });
});
