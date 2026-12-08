"use server";

import { hasLocale } from "next-intl";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { serverEnv } from "@/env/server";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { getSessionUserId } from "@/server/auth/actor";
import { resolveCookieSecret } from "@/server/cookie-secret";
import { getInviteDeps } from "@/server/invites/runtime";
import { startInvite } from "@/server/invites/service";
import {
  ANON_COOKIE,
  appCookieOptions,
  INVITE_COOKIE,
  readSignedCookie,
  signCookie,
} from "@/server/signed-cookie";

/**
 * The invite "Start" button (ruling R16): the only place that claims a code's
 * anonymous session and writes ts_anon. A server action, so it is a POST that Next
 * protects against CSRF (the Origin header must match the host) and it works before
 * hydration. The code comes from the signed ts_invite cookie set by the invite link.
 * - no valid ts_invite, or the code no longer opens → the "beta is closed" page;
 * - signed-in visitor → the app (its gate redeems ts_invite; nothing is claimed);
 * - the device holding the code's live session, or the first start → ts_anon + app;
 * - a later device → sign-up (the code is redeemed after it).
 */
export async function startInviteAction(formData: FormData): Promise<void> {
  assertAppEnabled();
  const raw = formData.get("locale");
  const locale =
    typeof raw === "string" && hasLocale(routing.locales, raw)
      ? raw
      : routing.defaultLocale;

  const store = await cookies();
  const secret = resolveCookieSecret(serverEnv);
  const code = readSignedCookie(
    INVITE_COOKIE,
    store.get(INVITE_COOKIE)?.value,
    secret,
  );
  if (!code) redirect(`/${locale}/invite`);
  if ((await getSessionUserId()) !== null) redirect(`/${locale}/app`);

  const result = await startInvite(code, await getInviteDeps(), {
    anonId: readSignedCookie(
      ANON_COOKIE,
      store.get(ANON_COOKIE)?.value,
      secret,
    ),
  });
  if (!result.ok) redirect(`/${locale}/invite`);
  if (!result.anonId) redirect(`/${locale}/sign-up`);

  const origin = (await headers()).get("origin") ?? "";
  store.set(
    ANON_COOKIE,
    signCookie(ANON_COOKIE, result.anonId, secret),
    appCookieOptions(origin.startsWith("https:")),
  );
  redirect(`/${locale}/app`);
}
