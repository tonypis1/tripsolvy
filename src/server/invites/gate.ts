import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { serverEnv } from "@/env/server";
import { getActor, type Actor } from "@/server/auth/actor";
import { resolveCookieSecret } from "@/server/cookie-secret";
import { sendWelcomeEmail } from "@/server/email/notify";
import { afterEmail } from "@/server/email/runtime";
import { INVITE_COOKIE, readSignedCookie } from "@/server/signed-cookie";
import { getInviteDeps } from "./runtime";
import { redeemInvite } from "./service";

export type AppAccess =
  | { kind: "signed-out" }
  | { kind: "closed" }
  | {
      kind: "open";
      actor: Actor;
      /** Only on the request that redeemed the invite: the sign-up is complete. */
      justRedeemed?: true;
    };

/**
 * Who may use the app, once per request (React `cache`: the layout and the page share
 * one result, so a ts_invite cookie is redeemed at most once per request).
 * - user with a redeemed invite → open;
 * - user without, but with a signed ts_invite cookie (set by the invite link) that
 *   redeems now → open (layouts cannot write cookies, so the used cookie stays until
 *   it expires);
 * - any other user → closed ("beta is closed");
 * - anonymous invite session → open (the first use);
 * - nobody → signed-out.
 *
 * Next renders a page even when its layout does not place `children`, so every app
 * page checks this too before rendering anything personal.
 */
export const getAppAccess = cache(async (): Promise<AppAccess> => {
  const actor = await getActor();
  if (!actor) return { kind: "signed-out" };
  if (actor.kind === "anon" || actor.inviteRedeemed) {
    return { kind: "open", actor };
  }
  const code = readSignedCookie(
    INVITE_COOKIE,
    (await cookies()).get(INVITE_COOKIE)?.value,
    resolveCookieSecret(serverEnv),
  );
  if (!code) return { kind: "closed" };
  const result = await redeemInvite(actor.userId, code, await getInviteDeps());
  if (result === "invalid") return { kind: "closed" };
  // Once: only the request that redeemed the code sends the welcome (Task 20).
  if (result === "redeemed") {
    const { userId } = actor;
    afterEmail("welcome", (deps) => sendWelcomeEmail(userId, deps));
    return {
      kind: "open",
      actor: { ...actor, inviteRedeemed: true },
      justRedeemed: true,
    };
  }
  return { kind: "open", actor: { ...actor, inviteRedeemed: true } };
});
