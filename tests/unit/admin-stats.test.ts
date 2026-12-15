import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { formatBetaStats, loadBetaStats } from "@/server/admin/stats";
import {
  budgetState,
  invites,
  purchases,
  requests,
  users,
} from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

// Task 23: `pnpm admin:stats --since YYYY-MM-DD` prints the beta by day (UTC).

const DAY1 = new Date("2026-12-10T09:00:00Z");
const DAY2 = new Date("2026-12-11T18:00:00Z");
const NOW = new Date("2026-12-11T20:00:00Z");

describe("beta stats (PGlite)", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(
      sql`truncate ${users}, ${invites}, ${budgetState} cascade`,
    );
  });

  async function seed() {
    const [ada] = await db
      .insert(users)
      .values({ clerkUserId: "user_ada", locale: "it", createdAt: DAY1 })
      .returning();
    const [bob] = await db
      .insert(users)
      .values({ clerkUserId: "user_bob", locale: "en", createdAt: DAY2 })
      .returning();
    await db
      .insert(invites)
      .values([
        { codeHash: "a", redeemedByUserId: ada!.id, redeemedAt: DAY1 },
        { codeHash: "b", redeemedByUserId: bob!.id, redeemedAt: DAY2 },
        { codeHash: "c" },
      ]);
    const base = {
      userId: ada!.id,
      cityCode: "lisbon" as const,
      inputSummary: {},
    };
    await db.insert(requests).values([
      {
        ...base,
        kind: "now",
        status: "completed",
        grantSource: "free",
        feedback: "up",
        aiCostEur: "0.01000",
        placesCostEur: "0.02000",
        createdAt: DAY1,
      },
      {
        ...base,
        kind: "check",
        status: "completed",
        grantSource: "free",
        feedback: "down",
        aiCostEur: "0.00500",
        createdAt: DAY1,
      },
      {
        ...base,
        kind: "check",
        status: "refunded",
        grantSource: "free",
        createdAt: DAY2,
      },
      {
        ...base,
        kind: "now",
        status: "refused",
        result: { refusal: "no_credit" },
        createdAt: DAY2,
      },
      {
        ...base,
        kind: "check",
        status: "refused",
        result: { refusal: "rate_limited" },
        createdAt: DAY2,
      },
    ]);
    await db.insert(purchases).values([
      {
        userId: ada!.id,
        slot: 1,
        product: "trip_pass",
        amountEur: "4.99",
        status: "paid",
        createdAt: DAY2,
      },
      {
        userId: ada!.id,
        slot: 2,
        product: "check_pack",
        amountEur: "2.99",
        status: "failed",
        createdAt: DAY2,
      },
    ]);
    await db
      .insert(budgetState)
      .values({ month: "2026-12", spentEur: "0.03500", ceilingEur: "150" });
  }

  it("counts each day from --since to today", async () => {
    await seed();
    const stats = await loadBetaStats(new Date("2026-12-09T00:00:00Z"), {
      db,
      now: () => NOW,
    });
    expect(stats.days.map((d) => d.day)).toEqual([
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
    ]);
    const [empty, first, second] = stats.days;
    expect(empty).toMatchObject({ users: 0, invitesRedeemed: 0, now: 0 });
    expect(first).toEqual({
      day: "2026-12-10",
      users: 1,
      invitesRedeemed: 1,
      now: 1,
      check: 1,
      refunds: 0,
      thumbsUp: 1,
      thumbsDown: 1,
      paywallViews: 0,
      purchases: { trip_pass: 0, check_pack: 0, annual: 0 },
      spendEur: 0.035,
    });
    expect(second).toMatchObject({
      users: 1,
      invitesRedeemed: 1,
      now: 0,
      check: 1,
      refunds: 1,
      paywallViews: 1,
      purchases: { trip_pass: 1, check_pack: 0, annual: 0 },
      spendEur: 0,
    });
    expect(stats.budget).toEqual({
      month: "2026-12",
      spentEur: 0.035,
      ceilingEur: 150,
    });
  });

  it("prints a table with the totals and the budget line", async () => {
    await seed();
    const text = formatBetaStats(
      await loadBetaStats(new Date("2026-12-10T00:00:00Z"), {
        db,
        now: () => NOW,
      }),
    );
    expect(text).toContain("2026-12-10");
    expect(text).toContain("total");
    expect(text).toMatch(/Spend this month: 0\.04 EUR of 150\.00 EUR/);
    expect(text).not.toContain("user_ada");
  });
});
