import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * True when the Authorization header is exactly `Bearer <secret>`. Both sides are
 * hashed to equal-length digests first, so the comparison is constant-time and
 * does not leak the secret's length.
 */
export function bearerMatches(
  authorization: string | null,
  secret: string | undefined,
): boolean {
  if (!secret || !authorization) return false;
  return timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`));
}
