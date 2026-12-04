import { createHash } from "node:crypto";
import { z } from "zod";

/** Trim + lowercase. Emails are validated as ASCII-only, so this matches SQL `lower()`. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** sha256 hex of the normalized email (used for suppressions and rate-limit keys). */
export function hashEmail(email: string): string {
  return createHash("sha256").update(normalizeEmail(email)).digest("hex");
}

// Printable ASCII only: keeps JS toLowerCase() and Postgres lower() in agreement and
// rules out look-alike Unicode addresses.
const PRINTABLE_ASCII = /^[\x21-\x7e]+$/;

const emailSchema = z.string().max(254).regex(PRINTABLE_ASCII).pipe(z.email());

/** Returns the normalized email when valid, otherwise null. */
export function parseEmail(raw: string): string | null {
  const result = emailSchema.safeParse(normalizeEmail(raw));
  return result.success ? result.data : null;
}

/** Returns the value when it is one of the allowed options, otherwise null. */
export function pickAllowed<T extends string>(
  allowed: readonly T[],
  value: string | undefined,
): T | null {
  return allowed.find((option) => option === value) ?? null;
}
