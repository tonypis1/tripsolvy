import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import {
  anonSessions,
  budgetState,
  entitlements,
  invites,
  requests,
  trips,
  users,
  waitlist,
} from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const row = (email: string) => ({
  email,
  locale: "en" as const,
  tokenHash: "a".repeat(64),
  tokenExpiresAt: new Date("2026-12-06T00:00:00Z"),
  consentTextVersion: "2026-12-04",
});

// Drizzle wraps driver errors; the Postgres error (with its SQLSTATE code) is the cause.
async function pgErrorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause;
    return cause?.code ?? (error as { code?: string }).code ?? "unknown";
  }
  return "no error";
}

const UNIQUE_VIOLATION = "23505";

// One PGlite per file (booting it is slow); tables are emptied between tests.
describe("Phase 2 tables", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(
      sql`truncate ${users}, ${invites}, ${waitlist}, ${budgetState} cascade`,
    );
  });

  const CHECK_VIOLATION = "23514";
  const FK_VIOLATION = "23503";

  async function newUser(clerkUserId: string) {
    const [user] = await db
      .insert(users)
      .values({ clerkUserId, locale: "en" })
      .returning();
    if (!user) throw new Error("user not inserted");
    return user;
  }

  async function newAnon() {
    const [invite] = await db
      .insert(invites)
      .values({ codeHash: crypto.randomUUID() })
      .returning();
    const [anon] = await db
      .insert(anonSessions)
      .values({ inviteId: invite!.id, ipHash: "h" })
      .returning();
    return anon!;
  }

  it("applies defaults to users and rejects a duplicate Clerk id", async () => {
    const user = await newUser("user_1");
    expect(user.passReminders).toBe(true);
    expect(user.deletedAt).toBeNull();
    expect(await pgErrorCode(newUser("user_1"))).toBe(UNIQUE_VIOLATION);
  });

  it("rejects a user locale outside en/it", async () => {
    const code = await pgErrorCode(
      db.insert(users).values({ clerkUserId: "u", locale: "fr" as "en" }),
    );
    expect(code).toBe(CHECK_VIOLATION);
  });

  it("rejects a trip with both userId and anonId", async () => {
    const user = await newUser("user_1");
    const anon = await newAnon();
    const code = await pgErrorCode(
      db
        .insert(trips)
        .values({ userId: user.id, anonId: anon.id, cityCode: "rome" }),
    );
    expect(code).toBe(CHECK_VIOLATION);
  });

  it("rejects a trip with neither userId nor anonId", async () => {
    const code = await pgErrorCode(
      db.insert(trips).values({ cityCode: "rome" }),
    );
    expect(code).toBe(CHECK_VIOLATION);
  });

  it("accepts a trip owned by exactly one of user or anonymous session", async () => {
    const user = await newUser("user_1");
    const anon = await newAnon();
    await db.insert(trips).values({ userId: user.id, cityCode: "rome" });
    await db.insert(trips).values({ anonId: anon.id, cityCode: "paris" });
    expect(await db.select().from(trips)).toHaveLength(2);
  });

  it("rejects a trip city outside the city codes", async () => {
    const user = await newUser("user_1");
    const code = await pgErrorCode(
      db.insert(trips).values({ userId: user.id, cityCode: "oslo" as "rome" }),
    );
    expect(code).toBe(CHECK_VIOLATION);
  });

  it("rejects the same user redeeming two different invites", async () => {
    const user = await newUser("user_1");
    await db
      .insert(invites)
      .values({ codeHash: "a", redeemedByUserId: user.id });
    const code = await pgErrorCode(
      db.insert(invites).values({ codeHash: "b", redeemedByUserId: user.id }),
    );
    expect(code).toBe(UNIQUE_VIOLATION);
  });

  it("rejects a duplicate invite code hash", async () => {
    await db.insert(invites).values({ codeHash: "a" });
    const code = await pgErrorCode(
      db.insert(invites).values({ codeHash: "a" }),
    );
    expect(code).toBe(UNIQUE_VIOLATION);
  });

  it("keeps the invite when its waitlist row is deleted", async () => {
    const [entry] = await db
      .insert(waitlist)
      .values(row("anna@example.com"))
      .returning();
    await db.insert(invites).values({ codeHash: "a", waitlistId: entry!.id });
    await db.delete(waitlist);
    const [invite] = await db.select().from(invites);
    expect(invite?.waitlistId).toBeNull();
  });

  it("allows one anonymous session per invite only", async () => {
    const anon = await newAnon();
    const code = await pgErrorCode(
      db.insert(anonSessions).values({ inviteId: anon.inviteId }),
    );
    expect(code).toBe(UNIQUE_VIOLATION);
  });

  describe("requests", () => {
    const base = {
      kind: "now" as const,
      cityCode: "rome" as const,
      inputSummary: { party: "solo" },
      status: "reserved" as const,
      grantSource: "free" as const,
    };

    it("accepts a reserved request and applies defaults", async () => {
      const user = await newUser("user_1");
      const [request] = await db
        .insert(requests)
        .values({ ...base, userId: user.id })
        .returning();
      expect(request?.result).toBeNull();
      expect(request?.feedback).toBeNull();
      expect(request?.createdAt).toBeInstanceOf(Date);
    });

    it("rejects a status outside the enum", async () => {
      const user = await newUser("user_1");
      const code = await pgErrorCode(
        db.insert(requests).values({
          ...base,
          userId: user.id,
          status: "pending" as "reserved",
        }),
      );
      expect(code).toBe(CHECK_VIOLATION);
    });

    it("rejects a kind outside now/check", async () => {
      const user = await newUser("user_1");
      const code = await pgErrorCode(
        db.insert(requests).values({
          ...base,
          userId: user.id,
          kind: "plan" as "now",
        }),
      );
      expect(code).toBe(CHECK_VIOLATION);
    });

    it("rejects a request with both owners or none", async () => {
      const user = await newUser("user_1");
      const anon = await newAnon();
      expect(
        await pgErrorCode(
          db
            .insert(requests)
            .values({ ...base, userId: user.id, anonId: anon.id }),
        ),
      ).toBe(CHECK_VIOLATION);
      expect(await pgErrorCode(db.insert(requests).values(base))).toBe(
        CHECK_VIOLATION,
      );
    });

    it("rejects a missing grant source unless the request was refused", async () => {
      const user = await newUser("user_1");
      const withoutGrant = {
        ...base,
        userId: user.id,
        grantSource: null,
      };
      expect(await pgErrorCode(db.insert(requests).values(withoutGrant))).toBe(
        CHECK_VIOLATION,
      );
      await db.insert(requests).values({ ...withoutGrant, status: "refused" });
    });

    it("rejects a grant source outside the enum", async () => {
      const user = await newUser("user_1");
      const code = await pgErrorCode(
        db.insert(requests).values({
          ...base,
          userId: user.id,
          grantSource: "gift" as "free",
        }),
      );
      expect(code).toBe(CHECK_VIOLATION);
    });

    it("rejects a feedback value outside up/down", async () => {
      const user = await newUser("user_1");
      const code = await pgErrorCode(
        db.insert(requests).values({
          ...base,
          userId: user.id,
          feedback: "meh" as "up",
        }),
      );
      expect(code).toBe(CHECK_VIOLATION);
    });

    it("rejects an unknown trip", async () => {
      const user = await newUser("user_1");
      const code = await pgErrorCode(
        db.insert(requests).values({
          ...base,
          userId: user.id,
          tripId: crypto.randomUUID(),
        }),
      );
      expect(code).toBe(FK_VIOLATION);
    });
  });

  describe("entitlements", () => {
    it("applies defaults and allows a null livemode", async () => {
      const user = await newUser("user_1");
      const [entitlement] = await db
        .insert(entitlements)
        .values({ userId: user.id, kind: "free", startsAt: new Date() })
        .returning();
      expect(entitlement?.requestsUsed).toBe(0);
      expect(entitlement?.livemode).toBeNull();
      expect(entitlement?.activatedAt).toBeNull();
    });

    it("rejects a kind outside the enum", async () => {
      const user = await newUser("user_1");
      const code = await pgErrorCode(
        db.insert(entitlements).values({
          userId: user.id,
          kind: "lifetime" as "free",
          startsAt: new Date(),
        }),
      );
      expect(code).toBe(CHECK_VIOLATION);
    });
  });

  describe("budget state", () => {
    it("applies the spend, ceiling and alert defaults", async () => {
      const [state] = await db
        .insert(budgetState)
        .values({ month: "2026-12" })
        .returning();
      expect(Number(state?.spentEur)).toBe(0);
      expect(Number(state?.ceilingEur)).toBe(150);
      expect(state?.alertedLevel).toBe("ok");
    });

    it("rejects a month that is not YYYY-MM", async () => {
      const code = await pgErrorCode(
        db.insert(budgetState).values({ month: "December" }),
      );
      expect(code).toBe(CHECK_VIOLATION);
    });
  });
});
