import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { activeTripCity, resolveTrip } from "@/server/trips/service";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const T0 = new Date("2026-12-10T08:00:00Z");
const hours = (h: number) => new Date(T0.getTime() + h * 3_600_000);

describe("activeTripCity (PGlite)", () => {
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
      .values({ clerkUserId: "active_trip", locale: "en" })
      .returning();
    userId = user!.id;
  });

  it("is null without a trip", async () => {
    expect(await activeTripCity({ userId }, T0, db)).toBeNull();
  });

  it("is the city of the latest trip while it is under 72 h old", async () => {
    await resolveTrip({ userId }, "rome", T0, db);
    await resolveTrip({ userId }, "paris", hours(1), db);
    expect(await activeTripCity({ userId }, hours(30), db)).toBe("paris");
  });

  it("is null once the trip has been idle for 72 h", async () => {
    await resolveTrip({ userId }, "rome", T0, db);
    expect(await activeTripCity({ userId }, hours(73), db)).toBeNull();
  });
});
