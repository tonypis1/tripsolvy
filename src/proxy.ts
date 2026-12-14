import { clerkMiddleware } from "@clerk/nextjs/server";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { parseServerEnv } from "./env/schema";
import { routing } from "./i18n/routing";
import { activeAuthMode, STUB_USER_COOKIE } from "./server/auth/mode";
import { isApiPath, needsClerk } from "./server/auth/paths";
import { ANON_COOKIE } from "./server/signed-cookie";

const intlMiddleware = createMiddleware(routing);
const mode = activeAuthMode(parseServerEnv(process.env));

// `/{locale}/app` and everything below it.
const APP_PATH = new RegExp(`^/(${routing.locales.join("|")})/app(?:/|$)`);

/**
 * Redirects an unauthenticated visit to the app to the sign-in page of its locale.
 * A ts_anon cookie (the invite-only anonymous first use) passes: the app layout
 * verifies its signature and session, and sends invalid ones to sign-in.
 */
function signInRedirect(req: NextRequest): NextResponse | undefined {
  if (req.cookies.get(ANON_COOKIE)?.value) return undefined;
  const locale = APP_PATH.exec(req.nextUrl.pathname)?.[1];
  if (!locale) return undefined;
  const url = req.nextUrl.clone();
  url.pathname = `/${locale}/sign-in`;
  url.search = "";
  return NextResponse.redirect(url);
}

// API routes are never locale-rewritten: they pass through untouched.
// Page routes: Clerk wraps next-intl by returning the intl middleware from the
// clerkMiddleware handler (https://clerk.com/docs/reference/nextjs/clerk-middleware,
// next-intl example). Clerk runs only for app-facing paths and API handlers
// (needsClerk), only when the app switch is on and AUTH_MODE is clerk: the public site
// goes straight to next-intl and works on deployments without Clerk keys.
const clerk =
  mode === "clerk"
    ? clerkMiddleware(async (auth, req) => {
        if (isApiPath(req.nextUrl.pathname)) return NextResponse.next();
        const { userId } = await auth();
        if (!userId) {
          const redirect = signInRedirect(req);
          if (redirect) return redirect;
        }
        return intlMiddleware(req);
      })
    : undefined;

export default async function proxy(
  req: NextRequest,
  event: Parameters<NonNullable<typeof clerk>>[1],
) {
  const { pathname } = req.nextUrl;
  if (clerk && needsClerk(pathname)) return clerk(req, event);
  if (isApiPath(pathname)) return NextResponse.next();
  if (mode === "stub" && !req.cookies.get(STUB_USER_COOKIE)?.value) {
    const redirect = signInRedirect(req);
    if (redirect) return redirect;
  }
  return intlMiddleware(req);
}

export const config = {
  // Skip /_next, /_vercel and the real static files. Unknown dotted paths (e.g.
  // /nope.txt) must go through locale routing so they end in the 404 page instead of
  // matching the [locale] segment as a locale. API routes are matched too: Clerk's
  // documented `/(api|trpc)(.*)` entry (https://clerk.com/docs/reference/nextjs/clerk-middleware)
  // makes auth() work in route handlers; outside clerk mode the proxy just passes them on.
  matcher: [
    "/((?!api(?:/|$)|_next(?:/|$)|_vercel(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$|manifest\\.webmanifest$|sw\\.js$|opengraph-image|images/|icons/).*)",
    "/(api|trpc)(.*)",
  ],
};
