import { eq } from "drizzle-orm";
import { connection } from "next/server";
import type { Locale } from "@/i18n/routing";
import { invites } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { ensureUser } from "./ensure-user";
import type { Actor } from "./types";

export type { Actor } from "./types";

export type ActorDeps = {
  db: Db;
  /** Signed-in user id from the active auth mode, or null. */
  sessionUserId: () => Promise<string | null>;
  /** Locale of the current request, used when the user row is created. */
  locale: () => Promise<Locale>;
};

/** Pure core of getActor: everything it touches is injected. */
export async function resolveActor(deps: ActorDeps): Promise<Actor | null> {
  const clerkUserId = await deps.sessionUserId();
  if (clerkUserId) {
    const locale = await deps.locale();
    const { userId } = await ensureUser(clerkUserId, locale, deps.db);
    const [redeemed] = await deps.db
      .select({ id: invites.id })
      .from(invites)
      .where(eq(invites.redeemedByUserId, userId))
      .limit(1);
    return {
      kind: "user",
      userId,
      locale,
      inviteRedeemed: Boolean(redeemed),
    };
  }
  // The signed ts_anon cookie branch (first-use anonymous session) is added with the
  // signed cookies in the invite-gate task.
  return null;
}

/** The current actor: the user session (Clerk, or the stub locally), else null. */
export async function getActor(): Promise<Actor | null> {
  // Request-time data from the first line: nothing below may run during prerendering
  // (opening the local PGlite database reads the clock).
  await connection();
  const [{ serverEnv }, { getDb }, { getLocale }] = await Promise.all([
    import("@/env/server"),
    import("@/server/db/client"),
    import("next-intl/server"),
  ]);
  const sessionUserId =
    serverEnv.AUTH_MODE === "clerk"
      ? (await import("./clerk")).getClerkUserId
      : (await import("./stub")).getStubUserId;
  return resolveActor({
    db: await getDb(),
    sessionUserId,
    locale: async () => (await getLocale()) as Locale,
  });
}
