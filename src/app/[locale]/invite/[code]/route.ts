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
import { checkInvite } from "@/server/invites/service";
import { clientIpFrom } from "@/server/ip-hash";
import {
  ANON_COOKIE,
  appCookieOptions,
  INVITE_COOKIE,
  readSignedCookie,
  signCookie,
} from "@/server/signed-cookie";

/**
 * The invite link (GET). Email scanners and prefetchers follow it too, so it never
 * claims anything (ruling R16). A code that opens sets only the signed ts_invite
 * cookie, then:
 * - signed-in visitor → the app, whose gate redeems ts_invite if this user has no
 *   invite yet (the code's anonymous session stays for the real recipient);
 * - the device that already holds this code's live anonymous session → the app;
 * - anyone else → the "Start" page, whose button (a server action) claims the code's
 *   anonymous session or sends a later device to sign-up.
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

  const result = await checkInvite(
    code,
    hashInviteIp(clientIpFrom(req.headers)),
    await getInviteDeps(),
    {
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

  const signedIn = (await getSessionUserId()) !== null;
  const response = NextResponse.redirect(
    to(signedIn || result.holdsSession ? "/app" : "/invite/start"),
    { status: 303, headers: noStore },
  );
  response.cookies.set(
    INVITE_COOKIE,
    signCookie(INVITE_COOKIE, normalized, secret),
    appCookieOptions(req.nextUrl.protocol === "https:"),
  );
  return response;
}
