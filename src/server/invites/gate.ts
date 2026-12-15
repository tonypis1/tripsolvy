import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { serverEnv } from "@/env/server";
import { getActor } from "@/server/auth/actor";
import { resolveCookieSecret } from "@/server/cookie-secret";
import { sendWelcomeEmail } from "@/server/email/notify";
import { afterEmail } from "@/server/email/runtime";
import { INVITE_COOKIE, readSignedCookie } from "@/server/signed-cookie";
import { getDb } from "@/server/db/client";
import { resolveAppAccess, type AppAccess } from "./access";
import { getInviteDeps } from "./runtime";

export type { AppAccess } from "./access";

/**
 * Who may use the app, once per request (React `cache`: the layout and the page share
 * one result, so a ts_invite cookie is redeemed at most once per request). The rules
 * are in resolveAppAccess. The ts_invite cookie is set by the invite link; layouts
 * cannot write cookies, so a used cookie stays until it expires.
 *
 * Next renders a page even when its layout does not place `children`, so every app
 * page checks this too before rendering anything personal.
 */
export const getAppAccess = cache(async (): Promise<AppAccess> => {
  const actor = await getActor();
  const code =
    actor && actor.kind !== "anon"
      ? readSignedCookie(
          INVITE_COOKIE,
          (await cookies()).get(INVITE_COOKIE)?.value,
          resolveCookieSecret(serverEnv),
        )
      : null;
  const { repo } = await getInviteDeps();
  const access = await resolveAppAccess(actor, code, {
    db: await getDb(),
    repo,
  });
  // Once: only the request that redeemed the code sends the welcome (Task 20).
  if (access.kind === "open" && access.justRedeemed) {
    const { actor: user } = access;
    if (user.kind === "user") {
      afterEmail("welcome", (deps) => sendWelcomeEmail(user.userId, deps));
    }
  }
  return access;
});
