import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adjustCredits, loadPassStatus } from "@/server/billing/entitlements";
import { entitlements, purchases, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  closeTestDb,
  createTestDb,
  grantFreeTier,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const NOW = new Date("2026-12-10T12:00:00Z");
const PAST = new Date("2026-12-01T00:00:00Z");
const hours = (h: number) => new Date(NOW.getTime() + h * 3_600_000);

describe("billing entitlements (PGlite)", () => {
  let db: Db;
  let userId: string;
  const deps = () => ({ db, now: () => NOW });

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
      .values({ clerkUserId: "billing_ent", locale: "it" })
      .returning();
    userId = user!.id;
  });

  it("reports nothing bought for a new user", async () => {
    expect(await loadPassStatus(userId, deps())).toEqual({
      tripPass: null,
      checkCredits: 0,
      annual: null,
      purchasesLeft: 3,
      tripPassEnded: false,
    });
  });

  it("says when the last Trip Pass has ended and no other is live", async () => {
    await db.insert(entitlements).values({
      userId,
      kind: "trip_pass",
      startsAt: PAST,
      activatedAt: PAST,
      cityCode: "lisbon",
      expiresAt: hours(-1),
      livemode: false,
    });
    const ended = await loadPassStatus(userId, deps());
    expect(ended.tripPass).toBeNull();
    expect(ended.tripPassEnded).toBe(true);

    await db.insert(entitlements).values({
      userId,
      kind: "trip_pass",
      startsAt: PAST,
      livemode: false,
    });
    expect((await loadPassStatus(userId, deps())).tripPassEnded).toBe(false);
  });

  it("reports an unused Trip Pass", async () => {
    await db.insert(entitlements).values({
      userId,
      kind: "trip_pass",
      startsAt: PAST,
      livemode: false,
    });
    const status = await loadPassStatus(userId, deps());
    expect(status.tripPass).toEqual({ state: "unused" });
  });

  it("reports an active pass with its city, end and requests used", async () => {
    await db.insert(entitlements).values({
      userId,
      kind: "trip_pass",
      startsAt: PAST,
      activatedAt: hours(-2),
      cityCode: "lisbon",
      requestsUsed: 3,
      expiresAt: hours(70),
      livemode: false,
    });
    expect((await loadPassStatus(userId, deps())).tripPass).toEqual({
      state: "active",
      city: "lisbon",
      expiresAt: hours(70),
      requestsUsed: 3,
      requestsMax: 40,
    });
  });

  it("ignores expired and revoked passes", async () => {
    await db.insert(entitlements).values([
      {
        userId,
        kind: "trip_pass",
        startsAt: PAST,
        activatedAt: hours(-80),
        cityCode: "lisbon",
        expiresAt: hours(-8),
      },
      { userId, kind: "trip_pass", startsAt: PAST, revokedAt: hours(-1) },
    ]);
    expect((await loadPassStatus(userId, deps())).tripPass).toBeNull();
  });

  it("sums live Check Pack credits and shows the Annual", async () => {
    await db.insert(entitlements).values([
      { userId, kind: "check_pack", creditsCheck: 5, startsAt: PAST },
      { userId, kind: "check_pack", creditsCheck: 2, startsAt: PAST },
      {
        userId,
        kind: "check_pack",
        creditsCheck: 5,
        startsAt: PAST,
        revokedAt: PAST,
      },
      {
        userId,
        kind: "annual",
        startsAt: PAST,
        expiresAt: hours(1000),
        periodStart: new Date("2026-12-01T00:00:00Z"),
        requestsUsed: 7,
        stripeRef: "sub_1",
      },
    ]);
    const status = await loadPassStatus(userId, deps());
    expect(status.checkCredits).toBe(7);
    expect(status.annual).toEqual({
      expiresAt: hours(1000),
      requestsUsed: 7,
      requestsMax: 60,
    });
  });

  it("counts the Annual's requests from zero in a new month", async () => {
    await db.insert(entitlements).values({
      userId,
      kind: "annual",
      startsAt: PAST,
      periodStart: new Date("2026-11-01T00:00:00Z"),
      requestsUsed: 50,
    });
    expect((await loadPassStatus(userId, deps())).annual?.requestsUsed).toBe(0);
  });

  it("counts purchases left (failed ones do not count)", async () => {
    await db.insert(purchases).values([
      {
        userId,
        slot: 1,
        product: "check_pack",
        amountEur: "2.99",
        status: "paid",
      },
      {
        userId,
        slot: 2,
        product: "check_pack",
        amountEur: "2.99",
        status: "failed",
      },
    ]);
    expect((await loadPassStatus(userId, deps())).purchasesLeft).toBe(2);
  });

  it("grants and revokes free credits", async () => {
    await grantFreeTier(db, userId);
    expect(await adjustCredits(userId, "grant", "check", 4, deps())).toBe(4);
    const credits = async () => {
      const rows = await db.select().from(entitlements);
      return {
        now: rows.reduce((sum, row) => sum + (row.creditsNow ?? 0), 0),
        check: rows.reduce((sum, row) => sum + (row.creditsCheck ?? 0), 0),
      };
    };
    expect(await credits()).toEqual({ now: 3, check: 7 });

    // Revoking more than is left empties every free grant and reports what it took.
    expect(await adjustCredits(userId, "revoke", "now", 10, deps())).toBe(3);
    expect(await adjustCredits(userId, "revoke", "check", 5, deps())).toBe(5);
    expect(await credits()).toEqual({ now: 0, check: 2 });
  });

  it("never touches paid credits when revoking", async () => {
    await db.insert(entitlements).values({
      userId,
      kind: "check_pack",
      creditsCheck: 5,
      startsAt: PAST,
    });
    expect(await adjustCredits(userId, "revoke", "check", 5, deps())).toBe(0);
    const [row] = await db.select().from(entitlements);
    expect(row!.creditsCheck).toBe(5);
  });
});
