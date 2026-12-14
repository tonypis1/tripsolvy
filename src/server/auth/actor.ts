import { and, eq, isNull } from "drizzle-orm";
import { connection } from "next/server";
import type { Locale } from "@/i18n/routing";
import { anonSessions, invites, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import type { SessionActor } from "./types";

export type { Actor, SessionActor, SignedInVisitor } from "./types";

export type ActorDeps = {
  db: Db;
  /** Signed-in user id from the active auth mode, or null. */
  sessionUserId: () => Promise<string | null>;
  /** Locale of the current request (stored when the invite creates the user). */
  locale: () => Promise<Locale>;
  /** Anonymous session id from a correctly signed ts_anon cookie, or null. */
  anonSessionId?: () => Promise<string | null>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pure core of getActor: everything it touches is injected. */
export async function resolveActor(
  deps: ActorDeps,
): Promise<SessionActor | null> {
  const clerkUserId = await deps.sessionUserId();
  if (clerkUserId) {
    const locale = await deps.locale();
    // Read only: the user row is created by the invite redemption (resolveAppAccess).
    const [user] = await deps.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.clerkUserId, clerkUserId))
      .limit(1);
    if (!user) return { kind: "signed-in", clerkUserId, locale };
    const userId = user.id;
    const [redeemed] = await deps.db
      .select({ id: invites.id })
      .from(invites)
      // A revoked invite no longer grants access, even after redemption.
      .where(
        and(eq(invites.redeemedByUserId, userId), isNull(invites.revokedAt)),
      )
      .limit(1);
    return {
      kind: "user",
      userId,
      locale,
      inviteRedeemed: Boolean(redeemed),
    };
  }
  // No user session: the invite-only anonymous first use, while its session is not
  // merged into an account and its invite is neither revoked nor redeemed.
  const anonId = await deps.anonSessionId?.();
  if (!anonId || !UUID.test(anonId)) return null;
  const [session] = await deps.db
    .select({ id: anonSessions.id })
    .from(anonSessions)
    .innerJoin(invites, eq(invites.id, anonSessions.inviteId))
    .where(
      and(
        eq(anonSessions.id, anonId),
        isNull(anonSessions.mergedIntoUserId),
        isNull(invites.revokedAt),
        // A claim that committed during a redemption is never merged: the redeemed
        // invite ends it anyway.
        isNull(invites.redeemedByUserId),
      ),
    )
    .limit(1);
  return session ? { kind: "anon", anonId: session.id } : null;
}

/**
 * The signed-in (Clerk, or stub locally) user id, or null. No database access: route
 * handlers use it to tell a signed-in visitor apart without creating the user row.
 */
export async function getSessionUserId(): Promise<string | null> {
  const { serverEnv } = await import("@/env/server");
  return serverEnv.AUTH_MODE === "clerk"
    ? (await import("./clerk")).getClerkUserId()
    : (await import("./stub")).getStubUserId();
}

/**
 * The current actor: the app user of the session (Clerk, or the stub locally), or a
 * signed-in visitor with no app user yet, else a valid signed ts_anon cookie whose
 * session is not merged, else null.
 */
export async function getActor(): Promise<SessionActor | null> {
  // Request-time data from the first line: nothing below may run during prerendering
  // (opening the local PGlite database reads the clock).
  await connection();
  const [
    { serverEnv },
    { getDb },
    { getLocale },
    { cookies },
    { resolveCookieSecret },
    { ANON_COOKIE, readSignedCookie },
  ] = await Promise.all([
    import("@/env/server"),
    import("@/server/db/client"),
    import("next-intl/server"),
    import("next/headers"),
    import("@/server/cookie-secret"),
    import("@/server/signed-cookie"),
  ]);
  return resolveActor({
    db: await getDb(),
    sessionUserId: getSessionUserId,
    locale: async () => (await getLocale()) as Locale,
    anonSessionId: async () =>
      readSignedCookie(
        ANON_COOKIE,
        (await cookies()).get(ANON_COOKIE)?.value,
        resolveCookieSecret(serverEnv),
      ),
  });
}
