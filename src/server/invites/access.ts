import { eq } from "drizzle-orm";
import { ensureUser } from "@/server/auth/ensure-user";
import type { Actor, SessionActor } from "@/server/auth/types";
import { users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import type { InviteRepository } from "./repository";
import { isRedeemable, redeemInvite } from "./service";

export type AppAccess =
  | { kind: "signed-out" }
  | { kind: "closed" }
  | {
      kind: "open";
      actor: Actor;
      /** Only on the request that redeemed the invite: the sign-up is complete. */
      justRedeemed?: true;
    };

export type AppAccessDeps = { db: Db; repo: InviteRepository };

/**
 * Pure core of getAppAccess (gate.ts): who may use the app, given the session's actor
 * and the code from the signed ts_invite cookie (or null).
 * - user with a redeemed invite, or the anonymous invite session → open;
 * - user, or signed-in visitor, whose cookie code redeems now → open, justRedeemed;
 * - anyone else signed in → closed ("beta is closed");
 * - nobody → signed-out.
 *
 * A signed-in visitor gets an app user only here, for a code that can still be
 * redeemed: a Clerk account alone stores nothing, and a deleted account (whose sign-in
 * token stays valid for a moment, and whose browser still sends the used code) is not
 * recreated.
 */
export async function resolveAppAccess(
  actor: SessionActor | null,
  code: string | null,
  deps: AppAccessDeps,
): Promise<AppAccess> {
  if (!actor) return { kind: "signed-out" };
  if (actor.kind === "anon") return { kind: "open", actor };
  if (actor.kind === "user" && actor.inviteRedeemed) {
    return { kind: "open", actor };
  }
  if (!code) return { kind: "closed" };

  let user: Extract<Actor, { kind: "user" }>;
  let created = false;
  if (actor.kind === "signed-in") {
    if (!(await isRedeemable(code, deps.repo))) return { kind: "closed" };
    const ensured = await ensureUser(actor.clerkUserId, actor.locale, deps.db);
    created = ensured.created;
    user = {
      kind: "user",
      userId: ensured.userId,
      locale: actor.locale,
      inviteRedeemed: false,
    };
  } else {
    user = actor;
  }

  const result = await redeemInvite(user.userId, code, { repo: deps.repo });
  if (result === "invalid") {
    // Someone else redeemed the code in between: drop the user made for it.
    if (created) await deps.db.delete(users).where(eq(users.id, user.userId));
    return { kind: "closed" };
  }
  const open = { ...user, inviteRedeemed: true };
  return result === "redeemed"
    ? { kind: "open", actor: open, justRedeemed: true }
    : { kind: "open", actor: open };
}
