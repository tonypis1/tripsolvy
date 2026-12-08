import { clerkMiddleware } from "@clerk/nextjs/server";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { parseServerEnv } from "./env/schema";
import { routing } from "./i18n/routing";
import { activeAuthMode, STUB_USER_COOKIE } from "./server/auth/mode";

const intlMiddleware = createMiddleware(routing);
const mode = activeAuthMode(parseServerEnv(process.env));

// `/{locale}/app` and everything below it.
const APP_PATH = new RegExp(`^/(${routing.locales.join("|")})/app(?:/|$)`);

/** Redirects an unauthenticated visit to the app to the sign-in page of its locale. */
function signInRedirect(req: NextRequest): NextResponse | undefined {
  const locale = APP_PATH.exec(req.nextUrl.pathname)?.[1];
  if (!locale) return undefined;
  const url = req.nextUrl.clone();
  url.pathname = `/${locale}/sign-in`;
  url.search = "";
  return NextResponse.redirect(url);
}

// Clerk wraps next-intl by returning the intl middleware from the clerkMiddleware
// handler: https://clerk.com/docs/reference/nextjs/clerk-middleware (next-intl example).
// Clerk only runs when the app switch is on and AUTH_MODE is clerk, so the landing site
// works on deployments that have no Clerk keys yet.
const proxy =
  mode === "clerk"
    ? clerkMiddleware(async (auth, req) => {
        const { userId } = await auth();
        if (!userId) {
          const redirect = signInRedirect(req);
          if (redirect) return redirect;
        }
        return intlMiddleware(req);
      })
    : (req: NextRequest) => {
        if (mode === "stub" && !req.cookies.get(STUB_USER_COOKIE)?.value) {
          const redirect = signInRedirect(req);
          if (redirect) return redirect;
        }
        return intlMiddleware(req);
      };

export default proxy;

export const config = {
  // Skip /api, /_next, /_vercel and the real static files only. Unknown dotted
  // paths (e.g. /nope.txt) must go through locale routing so they end in the
  // 404 page instead of matching the [locale] segment as a locale.
  matcher: [
    "/((?!api(?:/|$)|_next(?:/|$)|_vercel(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$|opengraph-image|images/).*)",
  ],
};
