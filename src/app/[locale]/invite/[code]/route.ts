import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/env/server";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { resolveCookieSecret } from "@/server/cookie-secret";
import { normalizeInviteCode } from "@/server/invites/codes";
import { getInviteDeps, hashInviteIp } from "@/server/invites/runtime";
import { openInvite } from "@/server/invites/service";
import { clientIpFrom } from "@/server/ip-hash";
import {
  ANON_COOKIE,
  APP_COOKIE_MAX_AGE_S,
  INVITE_COOKIE,
  signCookie,
} from "@/server/signed-cookie";

/**
 * The invite link. A code that opens sets the signed ts_invite cookie (redeemed after
 * sign-up) and, on the first open, the ts_anon cookie of the code's single anonymous
 * session, then goes to the app; a later open on another device goes to sign-up.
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

  const result = await openInvite(
    code,
    hashInviteIp(clientIpFrom(req.headers)),
    await getInviteDeps(),
  );
  const normalized = normalizeInviteCode(code);
  if (!result.ok || !normalized) {
    return NextResponse.redirect(to("/invite"), {
      status: 303,
      headers: noStore,
    });
  }

  // The device that already holds the anonymous session (a second click on the
  // link) keeps it; the layout re-checks the cookie.
  const keepsAnon = Boolean(req.cookies.get(ANON_COOKIE)?.value);
  const response = NextResponse.redirect(
    to(result.anonId || keepsAnon ? "/app" : "/sign-up"),
    { status: 303, headers: noStore },
  );
  const secret = resolveCookieSecret(serverEnv);
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: req.nextUrl.protocol === "https:",
    path: "/",
    maxAge: APP_COOKIE_MAX_AGE_S,
  };
  response.cookies.set(INVITE_COOKIE, signCookie(normalized, secret), options);
  if (result.anonId) {
    response.cookies.set(
      ANON_COOKIE,
      signCookie(result.anonId, secret),
      options,
    );
  }
  return response;
}
