import { routing } from "@/i18n/routing";

// App-facing path segments that need a Clerk session context. "invite" is listed for the
// invite page that ships with the invite gate. When another app-facing route appears,
// extend this list and give it a layout with <AuthProvider>.
const APP_SEGMENTS = ["app", "sign-in", "sign-up", "invite"] as const;

const CLERK_PATH = new RegExp(
  `^/(?:${routing.locales.join("|")})/(?:${APP_SEGMENTS.join("|")})(?:/|$)`,
);

/** API handlers (never locale-rewritten): `/api` and everything below it. */
export function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

/**
 * Where Clerk runs: the app-facing pages and the API handlers. Every other page (the
 * public site) goes straight to next-intl, stays static and never gets Clerk JS or cookies.
 */
export function needsClerk(pathname: string): boolean {
  return isApiPath(pathname) || CLERK_PATH.test(pathname);
}
