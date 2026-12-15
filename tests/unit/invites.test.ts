import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { resolveActor } from "@/server/auth/actor";
import { ensureUser } from "@/server/auth/ensure-user";
import {
  anonSessions,
  entitlements,
  invites,
  requests,
  trips,
  users,
  waitlist,
} from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  hashInviteCode,
  newInviteCode,
  normalizeInviteCode,
} from "@/server/invites/codes";
import { createInviteRepository } from "@/server/invites/repository";
import {
  checkInvite,
  createInvites,
  redeemInvite,
  revokeInvite,
  startInvite,
  type InviteDeps,
} from "@/server/invites/service";
import { reserve, settle } from "@/server/quota/reserve";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const BASE_URL = "https://beta.example";

describe("invite codes", () => {
  it("are 26 unambiguous base32 characters with a sha256 hex hash", () => {
    const { code, codeHash } = newInviteCode();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{26}$/);
    expect(codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInviteCode(code)).toBe(codeHash);
    expect(newInviteCode().code).not.toBe(code);
  });

  it("normalize case and whitespace, and reject anything else", () => {
    const { code } = newInviteCode();
    expect(normalizeInviteCode(` ${code.toLowerCase()} `)).toBe(code);
    expect(normalizeInviteCode("O0I1")).toBeNull();
    expect(normalizeInviteCode(`${code}A`)).toBeNull();
  });
});

describe("invites service (PGlite)", () => {
  let db: Db;
  let deps: InviteDeps;
  let allowed: boolean;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.delete(requests);
    await db.delete(trips);
    await db.delete(anonSessions);
    await db.delete(invites);
    await db.delete(entitlements);
    await db.delete(users);
    await db.delete(waitlist);
    allowed = true;
    deps = {
      repo: createInviteRepository(db),
      baseUrl: BASE_URL,
      rateLimit: async () => allowed,
    };
  });

  async function addWaitlist(
    email: string,
    locale: "en" | "it",
    confirmed: boolean,
  ) {
    const [row] = await db
      .insert(waitlist)
      .values({
        email,
        locale,
        tokenHash: `t-${email}`,
        tokenExpiresAt: new Date(Date.now() + 86_400_000),
        consentTextVersion: "1",
        confirmedAt: confirmed ? new Date() : null,
      })
      .returning();
    return row!;
  }

  async function oneInvite(): Promise<string> {
    await addWaitlist("one@example.com", "en", true);
    const [created] = await createInvites(["one@example.com"], deps);
    return created!.link.split("/").at(-1)!;
  }

  it("createInvites skips unconfirmed waitlist rows and builds locale links", async () => {
    await addWaitlist("a@example.com", "it", true);
    await addWaitlist("b@example.com", "en", false);

    const created = await createInvites(
      [" A@Example.com ", "b@example.com", "nobody@example.com"],
      deps,
    );

    expect(created).toHaveLength(1);
    expect(created[0]!.email).toBe("a@example.com");
    expect(created[0]!.link).toMatch(
      new RegExp(`^${BASE_URL}/it/invite/[A-HJ-NP-Z2-9]{26}$`),
    );
    const rows = await db.select().from(invites);
    expect(rows).toHaveLength(1);
    // Only the hash is stored, never the code.
    const code = created[0]!.link.split("/").at(-1)!;
    expect(rows[0]!.codeHash).toBe(hashInviteCode(code));
    expect(JSON.stringify(rows)).not.toContain(code);
  });

  it("startInvite gives one anonymous session per code", async () => {
    const code = await oneInvite();

    const first = await startInvite(code, deps);
    const second = await startInvite(code, deps);

    expect(first).toMatchObject({ ok: true });
    expect(first.ok && first.anonId).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).toEqual({ ok: true, anonId: null });
    expect(await db.select().from(anonSessions)).toHaveLength(1);
  });

  // PGlite serialises statements: this proves the conditional insert refuses the
  // stale path, not real interleaving on Neon.
  it("two overlapping starts of one code still create one anonymous session", async () => {
    const code = await oneInvite();
    const results = await Promise.all([
      startInvite(code, deps),
      startInvite(code, deps),
    ]);
    const anonIds = results.map((r) => (r.ok ? r.anonId : "fail"));
    expect(anonIds.filter((id) => id !== null)).toHaveLength(1);
    expect(await db.select().from(anonSessions)).toHaveLength(1);
  });

  it("checkInvite (the link GET) validates but never claims the anonymous session", async () => {
    const code = await oneInvite();
    expect(await checkInvite(code, "ip-1", deps)).toEqual({
      ok: true,
      holdsSession: false,
    });
    expect(await checkInvite(code, "ip-2", deps)).toEqual({
      ok: true,
      holdsSession: false,
    });
    expect(await db.select().from(anonSessions)).toHaveLength(0);
    // The real recipient still gets the first use when they press Start.
    const started = await startInvite(code, deps);
    expect(started.ok && started.anonId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("checkInvite and startInvite: unknown, revoked, redeemed and rate-limited codes", async () => {
    const code = await oneInvite();
    for (const bad of [newInviteCode().code, "not-a-code"]) {
      expect(await checkInvite(bad, "ip", deps)).toEqual({
        ok: false,
        reason: "invalid",
      });
      expect(await startInvite(bad, deps)).toEqual({
        ok: false,
        reason: "invalid",
      });
    }

    allowed = false;
    expect(await checkInvite(code, "ip", deps)).toEqual({
      ok: false,
      reason: "rate_limited",
    });
    // A refused open creates nothing.
    expect(await db.select().from(anonSessions)).toHaveLength(0);
    allowed = true;

    const { userId } = await ensureUser("user_r", "en", db);
    expect(await redeemInvite(userId, code, deps)).toBe("redeemed");
    expect(await checkInvite(code, "ip", deps)).toEqual({
      ok: false,
      reason: "redeemed",
    });
    expect(await startInvite(code, deps)).toEqual({
      ok: false,
      reason: "redeemed",
    });
    expect(await db.select().from(anonSessions)).toHaveLength(0);
  });

  it("a revoked code: check and start return revoked and redemption fails", async () => {
    const code = await oneInvite();
    expect(await revokeInvite(hashInviteCode(code), deps)).toBe(true);
    expect(await revokeInvite(hashInviteCode(code), deps)).toBe(false);
    expect(await checkInvite(code, "ip", deps)).toEqual({
      ok: false,
      reason: "revoked",
    });
    expect(await startInvite(code, deps)).toEqual({
      ok: false,
      reason: "revoked",
    });
    const { userId } = await ensureUser("user_v", "en", db);
    expect(await redeemInvite(userId, code, deps)).toBe("invalid");
  });

  it("the same code redeemed by two users: the second gets invalid", async () => {
    const code = await oneInvite();
    const a = await ensureUser("user_a", "en", db);
    const b = await ensureUser("user_b", "en", db);

    expect(await redeemInvite(a.userId, code, deps)).toBe("redeemed");
    expect(await redeemInvite(b.userId, code, deps)).toBe("invalid");
    expect(await redeemInvite(a.userId, code, deps)).toBe("already_yours");

    const [row] = await db.select().from(invites);
    expect(row!.redeemedByUserId).toBe(a.userId);
    expect(row!.redeemedAt).toBeInstanceOf(Date);
  });

  it("a user who already redeemed one code cannot redeem a second", async () => {
    await addWaitlist("x@example.com", "en", true);
    await addWaitlist("y@example.com", "en", true);
    const links = await createInvites(["x@example.com", "y@example.com"], deps);
    const [first, second] = links.map((l) => l.link.split("/").at(-1)!);
    const { userId } = await ensureUser("user_two", "en", db);

    expect(await redeemInvite(userId, first!, deps)).toBe("redeemed");
    expect(await redeemInvite(userId, second!, deps)).toBe("invalid");
  });

  it("redemption merges the anonymous request and leaves creditsCheck === 2 when the anon used Check", async () => {
    const code = await oneInvite();
    const opened = await startInvite(code, deps);
    const anonId = opened.ok ? opened.anonId! : "";

    const [trip] = await db
      .insert(trips)
      .values({ anonId, cityCode: "lisbon" })
      .returning();
    await db.insert(requests).values({
      anonId,
      tripId: trip!.id,
      kind: "check",
      cityCode: "lisbon",
      inputSummary: {},
      status: "completed",
      grantSource: "anon",
    });
    await db
      .update(anonSessions)
      .set({ usedAt: new Date() })
      .where(eq(anonSessions.id, anonId));

    const { userId } = await ensureUser("user_m", "it", db);
    expect(await redeemInvite(userId, code, deps)).toBe("redeemed");

    const [session] = await db.select().from(anonSessions);
    expect(session!.mergedIntoUserId).toBe(userId);
    const [movedTrip] = await db.select().from(trips);
    expect(movedTrip).toMatchObject({ userId, anonId: null });
    const [movedRequest] = await db.select().from(requests);
    expect(movedRequest).toMatchObject({ userId, anonId: null });
    const [grant] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.userId, userId));
    expect(grant).toMatchObject({ creditsNow: 3, creditsCheck: 2 });

    // Redeeming again changes nothing (no double debit).
    expect(await redeemInvite(userId, code, deps)).toBe("already_yours");
    const [again] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.userId, userId));
    expect(again).toMatchObject({ creditsNow: 3, creditsCheck: 2 });
  });

  it("redemption after a refunded anonymous Check keeps creditsCheck === 3", async () => {
    const code = await oneInvite();
    const opened = await startInvite(code, deps);
    const anonId = opened.ok ? opened.anonId! : "";
    const quotaDeps = {
      db,
      now: () => new Date(),
      budgetLevel: async () => "ok" as const,
    };
    const reserved = await reserve(
      { kind: "anon", anonId },
      "check",
      "lisbon",
      quotaDeps,
    );
    if (!reserved.ok) throw new Error("expected the anonymous credit");
    await settle(reserved.requestId, "refunded", {}, quotaDeps);

    const { userId } = await ensureUser("user_r", "en", db);
    expect(await redeemInvite(userId, code, deps)).toBe("redeemed");
    const [grant] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.userId, userId));
    expect(grant).toMatchObject({ creditsNow: 3, creditsCheck: 3 });
  });

  it("redemption without anonymous use keeps the full free credits", async () => {
    const code = await oneInvite();
    await startInvite(code, deps);
    const { userId } = await ensureUser("user_n", "en", db);
    expect(await redeemInvite(userId, code, deps)).toBe("redeemed");
    const [grant] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.userId, userId));
    expect(grant).toMatchObject({ creditsNow: 3, creditsCheck: 3 });
  });

  it("credits come with the redemption: none before, the free tier after", async () => {
    const code = await oneInvite();
    const { userId } = await ensureUser("user_g", "en", db);
    expect(
      await db
        .select()
        .from(entitlements)
        .where(eq(entitlements.userId, userId)),
    ).toHaveLength(0);
    // Without a grant the quota refuses: nothing to spend before the invite.
    const quotaDeps = {
      db,
      now: () => new Date(),
      budgetLevel: async () => "ok" as const,
    };
    const refused = await reserve(
      { kind: "user", userId, locale: "en", inviteRedeemed: false },
      "check",
      "rome",
      quotaDeps,
    );
    expect(refused).toMatchObject({ ok: false, reason: "no_credit" });

    expect(await redeemInvite(userId, code, deps)).toBe("redeemed");
    const grants = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.userId, userId));
    expect(grants).toHaveLength(1);
    expect(grants[0]).toMatchObject({
      kind: "free",
      creditsNow: 3,
      creditsCheck: 3,
    });
  });

  it("a user who already holds a free grant is not granted twice on redemption", async () => {
    const code = await oneInvite();
    const { userId } = await ensureUser("user_legacy", "en", db);
    await db.insert(entitlements).values({
      userId,
      kind: "free",
      creditsNow: 1,
      creditsCheck: 1,
      startsAt: new Date(),
    });
    expect(await redeemInvite(userId, code, deps)).toBe("redeemed");
    const grants = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.userId, userId));
    expect(grants).toHaveLength(1);
    expect(grants[0]).toMatchObject({ creditsNow: 1, creditsCheck: 1 });
  });

  it("resolveActor: a valid, unmerged anonymous session is the anon actor", async () => {
    const code = await oneInvite();
    const opened = await startInvite(code, deps);
    const anonId = opened.ok ? opened.anonId! : "";
    const base = {
      db,
      sessionUserId: async () => null,
      locale: async () => "en" as const,
    };

    expect(
      await resolveActor({ ...base, anonSessionId: async () => anonId }),
    ).toEqual({ kind: "anon", anonId });
    expect(
      await resolveActor({
        ...base,
        anonSessionId: async () => "00000000-0000-4000-8000-000000000000",
      }),
    ).toBeNull();
    expect(
      await resolveActor({ ...base, anonSessionId: async () => "not-a-uuid" }),
    ).toBeNull();

    // The user session wins over the anonymous cookie.
    const asUser = await resolveActor({
      ...base,
      sessionUserId: async () => "user_s",
      anonSessionId: async () => anonId,
    });
    // (A signed-in visitor with no app user yet: the invite redemption creates it.)
    expect(asUser).toEqual({
      kind: "signed-in",
      clerkUserId: "user_s",
      locale: "en",
    });

    // Once merged into a user, the anonymous session no longer counts.
    const { userId } = await ensureUser("user_s", "en", db);
    await redeemInvite(userId, code, deps);
    expect(
      await resolveActor({ ...base, anonSessionId: async () => anonId }),
    ).toBeNull();
  });

  it("resolveActor: a revoked invite ends its anonymous session", async () => {
    const code = await oneInvite();
    const opened = await startInvite(code, deps);
    const anonId = opened.ok ? opened.anonId! : "";
    await revokeInvite(hashInviteCode(code), deps);
    expect(
      await resolveActor({
        db,
        sessionUserId: async () => null,
        locale: async () => "en",
        anonSessionId: async () => anonId,
      }),
    ).toBeNull();
  });

  it("revoking a redeemed invite removes the user's access", async () => {
    const code = await oneInvite();
    const { userId } = await ensureUser("user_k", "en", db);
    await redeemInvite(userId, code, deps);
    const deps2 = {
      db,
      sessionUserId: async () => "user_k",
      locale: async () => "en" as const,
    };
    expect(await resolveActor(deps2)).toMatchObject({ inviteRedeemed: true });
    await revokeInvite(hashInviteCode(code), deps);
    expect(await resolveActor(deps2)).toMatchObject({ inviteRedeemed: false });
  });

  it("start and check recognise a live anonymous session of this invite, and only that", async () => {
    const code = await oneInvite();
    const first = await startInvite(code, deps);
    const anonId = first.ok ? first.anonId! : "";

    // Same device again: its own live session for this code.
    expect(await startInvite(code, deps, { anonId })).toEqual({
      ok: true,
      anonId,
    });
    expect(await checkInvite(code, "ip-1", deps, { anonId })).toEqual({
      ok: true,
      holdsSession: true,
    });
    // Unknown, malformed or foreign session ids give no session (→ sign-up).
    for (const stale of [
      "00000000-0000-4000-8000-000000000000",
      "not-a-uuid",
    ]) {
      expect(await startInvite(code, deps, { anonId: stale })).toEqual({
        ok: true,
        anonId: null,
      });
      expect(await checkInvite(code, "ip-1", deps, { anonId: stale })).toEqual({
        ok: true,
        holdsSession: false,
      });
    }
    await addWaitlist("other@example.com", "en", true);
    const [other] = await createInvites(["other@example.com"], deps);
    const otherCode = other!.link.split("/").at(-1)!;
    const otherOpen = await startInvite(otherCode, deps);
    const otherAnon = otherOpen.ok ? otherOpen.anonId! : "";
    expect(await startInvite(code, deps, { anonId: otherAnon })).toEqual({
      ok: true,
      anonId: null,
    });
  });

  it("an unmerged anonymous session on a redeemed invite is not an actor", async () => {
    const code = await oneInvite();
    const { userId } = await ensureUser("user_race", "en", db);
    expect(await redeemInvite(userId, code, deps)).toBe("redeemed");
    // A claim that committed while the redeem ran (its CTE could not see it).
    const [invite] = await db.select().from(invites);
    const [late] = await db
      .insert(anonSessions)
      .values({ inviteId: invite!.id })
      .returning();
    expect(
      await resolveActor({
        db,
        sessionUserId: async () => null,
        locale: async () => "en",
        anonSessionId: async () => late!.id,
      }),
    ).toBeNull();
  });

  it("listInvites reports each invite's state without codes", async () => {
    const code = await oneInvite();
    const listed = await deps.repo.listInvites();
    expect(listed).toEqual([
      expect.objectContaining({
        codeHash: hashInviteCode(code),
        email: "one@example.com",
        state: "open",
      }),
    ]);
  });
});
