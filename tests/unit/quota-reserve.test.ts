import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { ensureUser } from "@/server/auth/ensure-user";
import type { Actor } from "@/server/auth/types";
import type { BudgetLevel } from "@/server/budget/levels";
import {
  anonSessions,
  entitlements,
  invites,
  requests,
  users,
} from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { recordRefusal, reserve, settle } from "@/server/quota/reserve";
import type { QuotaDeps } from "@/server/quota/types";
import {
  closeTestDb,
  createTestDb,
  grantFreeTier,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const T0 = new Date("2026-12-10T08:00:00Z");
const HOUR = 3_600_000;

describe("quota reserve/settle (PGlite)", () => {
  let db: Db;
  let clock: Date;
  let level: BudgetLevel;
  let deps: QuotaDeps;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${users}, ${invites} cascade`);
    clock = T0;
    level = "ok";
    deps = {
      db,
      now: () => clock,
      budgetLevel: async () => level,
      betaEndsAt: null,
    };
  });

  async function newUser(name: string): Promise<Actor> {
    const { userId } = await ensureUser(name, "en", db);
    await grantFreeTier(db, userId);
    return { kind: "user", userId, locale: "en", inviteRedeemed: true };
  }

  async function freeGrant(userId: string) {
    const [row] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.userId, userId));
    return row!;
  }

  async function setFree(userId: string, now: number, check: number) {
    await db
      .update(entitlements)
      .set({ creditsNow: now, creditsCheck: check })
      .where(eq(entitlements.userId, userId));
  }

  async function addEntitlement(
    userId: string,
    kind: "trip_pass" | "annual" | "check_pack",
    over: Partial<typeof entitlements.$inferInsert> = {},
  ) {
    const [row] = await db
      .insert(entitlements)
      .values({
        userId,
        kind,
        startsAt: new Date(T0.getTime() - HOUR),
        ...over,
      })
      .returning();
    return row!;
  }

  async function newAnon(): Promise<Actor & { kind: "anon" }> {
    const [invite] = await db
      .insert(invites)
      .values({ codeHash: crypto.randomUUID() })
      .returning();
    const [anon] = await db
      .insert(anonSessions)
      .values({ inviteId: invite!.id })
      .returning();
    return { kind: "anon", anonId: anon!.id };
  }

  it("a free reservation debits the credit and inserts a reserved request on a trip", async () => {
    const actor = await newUser("u_free");
    const result = await reserve(actor, "check", "rome", deps);
    expect(result).toMatchObject({ ok: true, source: "free" });
    if (!result.ok) throw new Error("expected ok");
    const userId = actor.kind === "user" ? actor.userId : "";
    expect(await freeGrant(userId)).toMatchObject({
      creditsNow: 3,
      creditsCheck: 2,
    });
    const [row] = await db
      .select()
      .from(requests)
      .where(eq(requests.id, result.requestId));
    expect(row).toMatchObject({
      status: "reserved",
      grantSource: "free",
      tripId: result.tripId,
      userId,
      kind: "check",
      cityCode: "rome",
    });
  });

  // PGlite serialises statements: this proves the conditional SQL refuses the stale
  // path, not real interleaving on Neon.
  it("two overlapping reserves on the last free Check → exactly one ok, credits never negative", async () => {
    const actor = await newUser("u_race");
    const userId = actor.kind === "user" ? actor.userId : "";
    await setFree(userId, 0, 1);

    const results = await Promise.all([
      reserve(actor, "check", "rome", deps),
      reserve(actor, "check", "rome", deps),
    ]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({
      ok: false,
      reason: "no_credit",
    });
    expect((await freeGrant(userId)).creditsCheck).toBe(0);
    const rows = await db.select().from(requests);
    expect(rows.map((r) => r.status).sort()).toEqual(["refused", "reserved"]);
  });

  it("settle refunded restores the credit, and settling again is a no-op", async () => {
    const actor = await newUser("u_refund");
    const userId = actor.kind === "user" ? actor.userId : "";
    const result = await reserve(actor, "now", "rome", deps);
    if (!result.ok) throw new Error("expected ok");
    expect((await freeGrant(userId)).creditsNow).toBe(2);

    await settle(result.requestId, "refunded", {}, deps);
    expect((await freeGrant(userId)).creditsNow).toBe(3);

    // A retry can never refund twice.
    await settle(result.requestId, "refunded", {}, deps);
    await settle(result.requestId, "failed", {}, deps);
    expect((await freeGrant(userId)).creditsNow).toBe(3);
    const [row] = await db.select().from(requests);
    expect(row!.status).toBe("refunded");
  });

  it("settle completed keeps the credit consumed and stores the record", async () => {
    const actor = await newUser("u_done");
    const userId = actor.kind === "user" ? actor.userId : "";
    const result = await reserve(actor, "now", "rome", deps);
    if (!result.ok) throw new Error("expected ok");
    await settle(
      result.requestId,
      "completed",
      {
        inputSummary: { mode: "eat" },
        result: { pick: "x" },
        model: "m-1",
        promptVersion: "p1",
        tokensIn: 10,
        tokensOut: 20,
        aiCostEur: 0.0012,
        latencyMs: 900,
      },
      deps,
    );
    await settle(result.requestId, "refunded", {}, deps);
    expect((await freeGrant(userId)).creditsNow).toBe(2);
    const [row] = await db.select().from(requests);
    expect(row).toMatchObject({
      status: "completed",
      inputSummary: { mode: "eat" },
      result: { pick: "x" },
      model: "m-1",
      tokensIn: 10,
      latencyMs: 900,
      aiCostEur: "0.00120",
    });
  });

  it("a Trip Pass's first use sets activatedAt, expiresAt (+72 h) and cityCode", async () => {
    const actor = await newUser("u_pass");
    const userId = actor.kind === "user" ? actor.userId : "";
    await setFree(userId, 0, 0);
    const pass = await addEntitlement(userId, "trip_pass", { livemode: false });

    const result = await reserve(actor, "now", "lisbon", deps);
    expect(result).toMatchObject({ ok: true, source: "trip_pass" });
    const [row] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.id, pass.id));
    expect(row).toMatchObject({
      activatedAt: T0,
      expiresAt: new Date(T0.getTime() + 72 * HOUR),
      cityCode: "lisbon",
      requestsUsed: 1,
    });

    // Bound to the city of first use.
    clock = new Date(T0.getTime() + HOUR);
    expect(await reserve(actor, "now", "paris", deps)).toEqual({
      ok: false,
      reason: "pass_other_city",
      passCity: "lisbon",
    });
  });

  it("BETA.endsAt earlier than 72 h → expiresAt === BETA.endsAt", async () => {
    const actor = await newUser("u_beta");
    const userId = actor.kind === "user" ? actor.userId : "";
    await setFree(userId, 0, 0);
    const pass = await addEntitlement(userId, "trip_pass");
    const endsAt = new Date(T0.getTime() + 10 * HOUR);
    deps = { ...deps, betaEndsAt: endsAt };

    await reserve(actor, "check", "rome", deps);
    const [row] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.id, pass.id));
    expect(row!.expiresAt).toEqual(endsAt);
  });

  it("a Trip Pass refund gives the request back", async () => {
    const actor = await newUser("u_pass_refund");
    const userId = actor.kind === "user" ? actor.userId : "";
    await setFree(userId, 0, 0);
    const pass = await addEntitlement(userId, "trip_pass");
    const result = await reserve(actor, "now", "rome", deps);
    if (!result.ok) throw new Error("expected ok");
    await settle(result.requestId, "failed", {}, deps);
    const [row] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.id, pass.id));
    expect(row!.requestsUsed).toBe(0);
  });

  it("refunding the request that activated a Trip Pass makes the pass fresh again", async () => {
    const actor = await newUser("u_pass_reset");
    const userId = actor.kind === "user" ? actor.userId : "";
    await setFree(userId, 0, 0);
    const endsAt = new Date(T0.getTime() + 30 * 24 * HOUR);
    deps = { ...deps, betaEndsAt: endsAt };
    const pass = await addEntitlement(userId, "trip_pass", {
      expiresAt: endsAt,
    });

    const first = await reserve(actor, "now", "lisbon", deps);
    if (!first.ok) throw new Error("expected ok");
    await settle(first.requestId, "refunded", {}, deps);
    const [fresh] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.id, pass.id));
    expect(fresh).toMatchObject({
      activatedAt: null,
      cityCode: null,
      expiresAt: endsAt,
      requestsUsed: 0,
    });
    // Settling again changes nothing.
    await settle(first.requestId, "failed", {}, deps);

    // A later first use activates it in another city, with a new 72 h window.
    clock = new Date(T0.getTime() + 5 * HOUR);
    const second = await reserve(actor, "check", "paris", deps);
    expect(second).toMatchObject({ ok: true, source: "trip_pass" });
    const [row] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.id, pass.id));
    expect(row).toMatchObject({
      activatedAt: clock,
      cityCode: "paris",
      expiresAt: new Date(clock.getTime() + 72 * HOUR),
      requestsUsed: 1,
    });
  });

  it("refunding a later Trip Pass request leaves the activation intact", async () => {
    const actor = await newUser("u_pass_keep");
    const userId = actor.kind === "user" ? actor.userId : "";
    await setFree(userId, 0, 0);
    const pass = await addEntitlement(userId, "trip_pass");

    const first = await reserve(actor, "now", "lisbon", deps);
    if (!first.ok) throw new Error("expected ok");
    await settle(first.requestId, "completed", {}, deps);
    clock = new Date(T0.getTime() + HOUR);
    const second = await reserve(actor, "now", "lisbon", deps);
    if (!second.ok) throw new Error("expected ok");
    await settle(second.requestId, "refunded", {}, deps);

    const [row] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.id, pass.id));
    expect(row).toMatchObject({
      activatedAt: T0,
      cityCode: "lisbon",
      expiresAt: new Date(T0.getTime() + 72 * HOUR),
      requestsUsed: 1,
    });
  });

  it("refunding the activating request while a later one is counted keeps the activation", async () => {
    const actor = await newUser("u_pass_two");
    const userId = actor.kind === "user" ? actor.userId : "";
    await setFree(userId, 0, 0);
    const pass = await addEntitlement(userId, "trip_pass");

    const first = await reserve(actor, "now", "lisbon", deps);
    clock = new Date(T0.getTime() + HOUR);
    const second = await reserve(actor, "now", "lisbon", deps);
    if (!first.ok || !second.ok) throw new Error("expected ok");
    await settle(first.requestId, "failed", {}, deps);

    const [row] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.id, pass.id));
    expect(row).toMatchObject({
      activatedAt: T0,
      cityCode: "lisbon",
      requestsUsed: 1,
    });
  });

  it("after losing the race twice, the refusal carries the fresh reason", async () => {
    const actor = await newUser("u_lost_twice");
    const userId = actor.kind === "user" ? actor.userId : "";
    await setFree(userId, 0, 0);
    const pass = await addEntitlement(userId, "trip_pass", {
      activatedAt: T0,
      expiresAt: new Date(T0.getTime() + 72 * HOUR),
      cityCode: "rome",
      requestsUsed: 39,
    });
    const setUsed = (n: number) =>
      db
        .update(entitlements)
        .set({ requestsUsed: n })
        .where(eq(entitlements.id, pass.id));
    // Another request takes the last slot right before each debit (and gives it
    // back once in between), so both decisions are stale.
    let debits = 0;
    const racingDb = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop !== "execute") return Reflect.get(target, prop, receiver);
        return async (...args: Parameters<Db["execute"]>) => {
          debits += 1;
          await setUsed(40);
          const result = await target.execute(...args);
          if (debits === 1) await setUsed(39);
          return result;
        };
      },
    });

    const result = await reserve(actor, "now", "rome", {
      ...deps,
      db: racingDb,
    });
    expect(debits).toBe(2);
    expect(result).toEqual({ ok: false, reason: "fair_use" });
    const [refused] = await db
      .select()
      .from(requests)
      .where(eq(requests.status, "refused"));
    expect(refused!.result).toEqual({ refusal: "fair_use" });
  });

  it("Annual counts per calendar month and stops at the fair-use cap", async () => {
    const actor = await newUser("u_annual");
    const userId = actor.kind === "user" ? actor.userId : "";
    await setFree(userId, 0, 0);
    const annual = await addEntitlement(userId, "annual", {
      periodStart: new Date("2026-12-01T00:00:00Z"),
      requestsUsed: 59,
    });

    expect(await reserve(actor, "now", "rome", deps)).toMatchObject({
      ok: true,
      source: "annual",
    });
    expect(await reserve(actor, "now", "rome", deps)).toEqual({
      ok: false,
      reason: "fair_use",
    });

    clock = new Date("2027-01-02T09:00:00Z");
    expect(await reserve(actor, "now", "rome", deps)).toMatchObject({
      ok: true,
      source: "annual",
    });
    const [row] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.id, annual.id));
    expect(row).toMatchObject({
      periodStart: new Date("2027-01-01T00:00:00Z"),
      requestsUsed: 1,
    });
  });

  it("Check Pack credits are used for Check only", async () => {
    const actor = await newUser("u_pack");
    const userId = actor.kind === "user" ? actor.userId : "";
    await setFree(userId, 0, 0);
    const pack = await addEntitlement(userId, "check_pack", {
      creditsCheck: 5,
    });
    expect(await reserve(actor, "check", "rome", deps)).toMatchObject({
      ok: true,
      source: "check_pack",
    });
    expect(await reserve(actor, "now", "rome", deps)).toEqual({
      ok: false,
      reason: "no_credit",
    });
    const [row] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.id, pack.id));
    expect(row!.creditsCheck).toBe(4);
  });

  it("the anonymous credit sets used_at, and a refund clears it again", async () => {
    const actor = await newAnon();
    const result = await reserve(actor, "check", "lisbon", deps);
    expect(result).toMatchObject({ ok: true, source: "anon" });
    if (!result.ok) throw new Error("expected ok");
    const [used] = await db.select().from(anonSessions);
    expect(used!.usedAt).toEqual(T0);
    expect(await reserve(actor, "now", "lisbon", deps)).toEqual({
      ok: false,
      reason: "no_credit",
    });

    await settle(result.requestId, "refunded", {}, deps);
    const [restored] = await db.select().from(anonSessions);
    expect(restored!.usedAt).toBeNull();
    expect(await reserve(actor, "now", "lisbon", deps)).toMatchObject({
      ok: true,
      source: "anon",
    });
  });

  it("budget refusals consume nothing and are recorded as refused rows", async () => {
    const actor = await newUser("u_budget");
    const userId = actor.kind === "user" ? actor.userId : "";
    level = "free_paused";
    expect(await reserve(actor, "now", "rome", deps)).toEqual({
      ok: false,
      reason: "budget_free_paused",
    });
    level = "all_paused";
    expect(await reserve(actor, "check", "rome", deps)).toEqual({
      ok: false,
      reason: "budget_all_paused",
    });
    expect(await freeGrant(userId)).toMatchObject({
      creditsNow: 3,
      creditsCheck: 3,
    });
    const rows = await db.select().from(requests);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toMatchObject({
        status: "refused",
        grantSource: null,
        tripId: null,
        entitlementId: null,
        userId,
      });
    }
    expect(rows.map((r) => r.result)).toEqual(
      expect.arrayContaining([
        { refusal: "budget_free_paused" },
        { refusal: "budget_all_paused" },
      ]),
    );
  });

  it("recordRefusal logs a caller-decided refusal (rate_limited)", async () => {
    const actor = await newAnon();
    await recordRefusal(actor, "now", "rome", "rate_limited", deps);
    const [row] = await db.select().from(requests);
    expect(row).toMatchObject({
      anonId: actor.anonId,
      status: "refused",
      grantSource: null,
      result: { refusal: "rate_limited" },
    });
    const [session] = await db.select().from(anonSessions);
    expect(session!.usedAt).toBeNull();
  });

  it("rate_limited rows are throttled to one per actor per 10 minutes", async () => {
    const a = await newUser("user_rl_a");
    const b = await newUser("user_rl_b");
    const rateLimitedRows = async () =>
      (await db.select().from(requests)).filter(
        (r) => (r.result as { refusal?: string }).refusal === "rate_limited",
      );

    await recordRefusal(a, "check", "rome", "rate_limited", deps);
    clock = new Date(T0.getTime() + 9 * 60_000);
    await recordRefusal(a, "now", "paris", "rate_limited", deps);
    await recordRefusal(b, "check", "rome", "rate_limited", deps);
    expect(await rateLimitedRows()).toHaveLength(2);

    clock = new Date(T0.getTime() + 11 * 60_000);
    await recordRefusal(a, "check", "rome", "rate_limited", deps);
    expect(await rateLimitedRows()).toHaveLength(3);

    // Other refusals are never throttled.
    await recordRefusal(a, "check", "rome", "no_credit", deps);
    await recordRefusal(a, "check", "rome", "no_credit", deps);
    expect(await db.select().from(requests)).toHaveLength(5);
  });
});
