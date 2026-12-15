import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { resolveActor } from "@/server/auth/actor";
import { ensureUser } from "@/server/auth/ensure-user";
import { entitlements, invites, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

describe("auth actor", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.delete(invites);
    await db.delete(entitlements);
    await db.delete(users);
  });

  it("ensureUser twice creates one user and grants nothing (the grant comes with the invite)", async () => {
    const first = await ensureUser("user_a", "it", db);
    const second = await ensureUser("user_a", "en", db);

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.userId).toBe(first.userId);

    const rows = await db.select().from(users);
    expect(rows).toHaveLength(1);
    // The first locale wins: a later call never rewrites the stored one.
    expect(rows[0]?.locale).toBe("it");

    // A Clerk account alone is not admitted to the beta: no free credits until an
    // invite is redeemed (src/server/invites/repository.ts).
    expect(await db.select().from(entitlements)).toHaveLength(0);
  });

  it("ensureUser reads first: an existing user causes no write statement", async () => {
    const first = await ensureUser("user_read", "en", db);
    // A handle whose raw statements (the upsert path) fail: only reads may run.
    const readOnly = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "execute") {
          return () => Promise.reject(new Error("write attempted"));
        }
        return Reflect.get(target, prop, receiver) as unknown;
      },
    });
    const again = await ensureUser("user_read", "it", readOnly);
    expect(again).toEqual({ userId: first.userId, created: false });
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it("resolveActor returns null without a session", async () => {
    const actor = await resolveActor({
      db,
      sessionUserId: async () => null,
      locale: async () => "en",
    });
    expect(actor).toBeNull();
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("resolveActor creates no user on sign-in: a visitor without an app user is only signed in", async () => {
    const deps = {
      db,
      sessionUserId: async () => "user_b",
      locale: async () => "it" as const,
    };
    expect(await resolveActor(deps)).toEqual({
      kind: "signed-in",
      clerkUserId: "user_b",
      locale: "it",
    });
    // The user row comes with the invite redemption (resolveAppAccess), not with the
    // sign-in: a deleted account whose token is still valid is not recreated here.
    expect(await db.select().from(users)).toHaveLength(0);
    expect(await db.select().from(entitlements)).toHaveLength(0);
  });

  it("resolveActor reports an existing user and its invite state", async () => {
    const deps = {
      db,
      sessionUserId: async () => "user_b",
      locale: async () => "it" as const,
    };
    const { userId } = await ensureUser("user_b", "it", db);
    expect(await resolveActor(deps)).toEqual({
      kind: "user",
      userId,
      locale: "it",
      inviteRedeemed: false,
    });

    await db.insert(invites).values({
      codeHash: "h".repeat(64),
      redeemedByUserId: userId,
      redeemedAt: new Date(),
    });
    expect(await resolveActor(deps)).toMatchObject({
      kind: "user",
      userId,
      inviteRedeemed: true,
    });
  });
});
