import { createHmac, timingSafeEqual } from "node:crypto";

// App cookie names. Both are strictly necessary (they carry the invite and the
// anonymous first use) and are listed on the cookies page.
/** Signed invite code, set by the invite link; redeemed after sign-up. */
export const INVITE_COOKIE = "ts_invite";
/** Signed anonymous session id: the invite-only first use without an account. */
export const ANON_COOKIE = "ts_anon";
/** Both app cookies live 30 days. */
export const APP_COOKIE_MAX_AGE_S = 30 * 24 * 60 * 60;

/** Attributes of both app cookies (httpOnly, sameSite lax, 30 days). */
export function appCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: APP_COOKIE_MAX_AGE_S,
  };
}

/**
 * Whether app cookies get the `secure` flag. On Vercel every request is HTTPS (always
 * secure); elsewhere (local dev, e2e behind a proxy) the first `x-forwarded-proto` entry
 * decides. The Origin header is never used: it is client-controlled and not about this hop.
 */
export function isSecureRequest(
  headers: Headers,
  env: { VERCEL?: string; VERCEL_ENV?: string },
): boolean {
  if (env.VERCEL || env.VERCEL_ENV) return true;
  const proto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return proto?.toLowerCase() === "https";
}

// The cookie name is part of the signed message, so a value signed for one cookie
// never verifies as another (both share COOKIE_SECRET).
function signatureOf(name: string, value: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`${name}:${value}`)
    .digest("base64url");
}

/** `value.signature`, the signature an HMAC-SHA256 (base64url) of `name:value`. */
export function signCookie(
  name: string,
  value: string,
  secret: string,
): string {
  return `${value}.${signatureOf(name, value, secret)}`;
}

/**
 * The value when the signature matches this cookie name (timing-safe comparison),
 * otherwise null.
 */
export function readSignedCookie(
  name: string,
  raw: string | undefined,
  secret: string,
): string | null {
  if (!raw) return null;
  const dot = raw.lastIndexOf(".");
  if (dot <= 0 || dot === raw.length - 1) return null;
  const value = raw.slice(0, dot);
  const given = Buffer.from(raw.slice(dot + 1));
  const expected = Buffer.from(signatureOf(name, value, secret));
  if (given.length !== expected.length) return null;
  return timingSafeEqual(given, expected) ? value : null;
}
