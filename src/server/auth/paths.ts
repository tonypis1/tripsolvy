import { routing } from "@/i18n/routing";

// App-facing path segments that need a Clerk session context. "invite" is listed for the
// invite page that ships with the invite gate. When another app-facing route appears,
// extend this list and put it under src/app/[locale]/(clerk), whose layout has <AuthProvider>.
const APP_SEGMENTS = ["app", "sign-in", "sign-up", "invite"] as const;

const CLERK_PATH = new RegExp(
  `^/(?:${routing.locales.join("|")})/(?:${APP_SEGMENTS.join("|")})(?:/|$)`,
);

/** API handlers (never locale-rewritten): `/api` and everything below it. */
export function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

// Machine-authenticated API paths (Bearer secret or provider signature, never a user
// session). Clerk must not parse their Authorization header as a session token.
// Prefix rule: `/api/health` itself and `/api/cron/...`, `/api/stripe/...` below it;
// `/api/healthz` is not exempt.
const MACHINE_API = /^\/api\/(?:health$|cron(?:\/|$)|stripe(?:\/|$))/;

/**
 * Where Clerk runs: the app-facing pages and the user-facing API handlers (not the machine-authenticated ones). Every other page (the
 * public site) goes straight to next-intl, stays static and never gets Clerk JS or cookies.
 */
export function needsClerk(pathname: string): boolean {
  if (MACHINE_API.test(pathname)) return false;
  return isApiPath(pathname) || CLERK_PATH.test(pathname);
}
