import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { anonSessions, entitlements, invites, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { newInviteCode } from "@/server/invites/codes";
import { resolveAppAccess } from "@/server/invites/access";
import { createInviteRepository } from "@/server/invites/repository";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

// The gate's decision for a signed-in visitor who has no app user yet. The app user row
// is created only when an invite is redeemed: a Clerk account alone stores nothing, and
// a deleted account whose sign-in token is still valid for a moment is not recreated.
describe("resolveAppAccess", () => {
  let db: Db;
  const signedIn = {
    kind: "signed-in" as const,
    clerkUserId: "user_new",
    locale: "it" as const,
  };

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.delete(anonSessions);
    await db.delete(invites);
    await db.delete(entitlements);
    await db.delete(users);
  });

  const deps = () => ({ db, repo: createInviteRepository(db) });

  it("is signed-out without an actor", async () => {
    expect(await resolveAppAccess(null, null, deps())).toEqual({
      kind: "signed-out",
    });
  });

  it("keeps a signed-in visitor without an invite out and stores nothing", async () => {
    expect(await resolveAppAccess(signedIn, null, deps())).toEqual({
      kind: "closed",
    });
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("does not recreate a deleted account from its leftover invite cookie", async () => {
    // The invite row went with the account; the browser still sends its code.
    const { code } = newInviteCode();
    expect(await resolveAppAccess(signedIn, code, deps())).toEqual({
      kind: "closed",
    });
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("creates the user when the invite is redeemed", async () => {
    const { code, codeHash } = newInviteCode();
    await db.insert(invites).values({ codeHash });

    const access = await resolveAppAccess(signedIn, code, deps());
    expect(access).toMatchObject({
      kind: "open",
      justRedeemed: true,
      actor: { kind: "user", locale: "it", inviteRedeemed: true },
    });
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.clerkUserId, "user_new"));
    expect(user).toBeDefined();
    const [invite] = await db.select().from(invites);
    expect(invite!.redeemedByUserId).toBe(user!.id);
  });

  it("does not create a user for an invite someone else redeemed", async () => {
    const { code, codeHash } = newInviteCode();
    const [other] = await db
      .insert(users)
      .values({ clerkUserId: "user_other", locale: "en" })
      .returning({ id: users.id });
    await db.insert(invites).values({
      codeHash,
      redeemedByUserId: other!.id,
      redeemedAt: new Date(),
    });

    expect(await resolveAppAccess(signedIn, code, deps())).toEqual({
      kind: "closed",
    });
    expect(
      await db.select().from(users).where(eq(users.clerkUserId, "user_new")),
    ).toHaveLength(0);
  });

  it("opens the app for an anonymous invite session and a user with a redeemed invite", async () => {
    const anon = { kind: "anon" as const, anonId: "a" };
    expect(await resolveAppAccess(anon, null, deps())).toEqual({
      kind: "open",
      actor: anon,
    });
    const user = {
      kind: "user" as const,
      userId: "u",
      locale: "en" as const,
      inviteRedeemed: true,
    };
    expect(await resolveAppAccess(user, null, deps())).toEqual({
      kind: "open",
      actor: user,
    });
  });
});
