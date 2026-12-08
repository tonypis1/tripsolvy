import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/env/server";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { getSessionUserId } from "@/server/auth/actor";
import { resolveCookieSecret } from "@/server/cookie-secret";
import { normalizeInviteCode } from "@/server/invites/codes";
import { getInviteDeps, hashInviteIp } from "@/server/invites/runtime";
import { openInvite } from "@/server/invites/service";
import { clientIpFrom } from "@/server/ip-hash";
import {
  ANON_COOKIE,
  APP_COOKIE_MAX_AGE_S,
  INVITE_COOKIE,
  readSignedCookie,
  signCookie,
} from "@/server/signed-cookie";

/**
 * The invite link. A code that opens sets the signed ts_invite cookie, then:
 * - signed-in visitor → the app, whose gate redeems ts_invite if this user has no
 *   invite yet; the code's anonymous session is never claimed for them, so the real
 *   recipient keeps the first use;
 * - the first anonymous open (or the device that holds this code's live session) →
 *   ts_anon and the app;
 * - any other device → sign-up (the code is redeemed after it).
 * Anything else (unknown, revoked, redeemed, rate limited) goes to the same friendly
 * "beta is closed" page, so the reason is never revealed.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ locale: string; code: string }> },
) {
  assertAppEnabled();
  const { locale, code } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const to = (path: string) => {
    const url = req.nextUrl.clone();
    url.pathname = `/${locale}${path}`;
    url.search = "";
    return url;
  };
  const noStore = { "Cache-Control": "no-store" };
  const secret = resolveCookieSecret(serverEnv);

  const signedIn = (await getSessionUserId()) !== null;
  const result = await openInvite(
    code,
    hashInviteIp(clientIpFrom(req.headers)),
    await getInviteDeps(),
    {
      claim: !signedIn,
      anonId: readSignedCookie(
        ANON_COOKIE,
        req.cookies.get(ANON_COOKIE)?.value,
        secret,
      ),
    },
  );
  const normalized = normalizeInviteCode(code);
  if (!result.ok || !normalized) {
    return NextResponse.redirect(to("/invite"), {
      status: 303,
      headers: noStore,
    });
  }

  const response = NextResponse.redirect(
    to(signedIn || result.anonId ? "/app" : "/sign-up"),
    { status: 303, headers: noStore },
  );
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: req.nextUrl.protocol === "https:",
    path: "/",
    maxAge: APP_COOKIE_MAX_AGE_S,
  };
  response.cookies.set(
    INVITE_COOKIE,
    signCookie(INVITE_COOKIE, normalized, secret),
    options,
  );
  if (result.anonId) {
    response.cookies.set(
      ANON_COOKIE,
      signCookie(ANON_COOKIE, result.anonId, secret),
      options,
    );
  }
  return response;
}
