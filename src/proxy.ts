import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // Skip /api, /_next, /_vercel and the real static files only. Unknown dotted
  // paths (e.g. /nope.txt) must go through locale routing so they end in the
  // 404 page instead of matching the [locale] segment as a locale.
  matcher: [
    "/((?!api(?:/|$)|_next(?:/|$)|_vercel(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$|opengraph-image|images/).*)",
  ],
};
