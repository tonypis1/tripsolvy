import type { ServerEnv } from "@/env/schema";

// Fixed on purpose: local dev and tests need a stable value. Never used on Vercel.
export const DEV_COOKIE_SECRET =
  "local-dev-only-cookie-secret-not-for-production";

/** The HMAC secret for signed app cookies. Required on Vercel; fixed fallback elsewhere. */
export function resolveCookieSecret(env: ServerEnv): string {
  if (env.COOKIE_SECRET) return env.COOKIE_SECRET;
  if (env.VERCEL || env.VERCEL_ENV) {
    throw new Error("COOKIE_SECRET is required on Vercel");
  }
  return DEV_COOKIE_SECRET;
}
