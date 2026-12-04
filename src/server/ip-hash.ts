import { createHmac, randomBytes } from "node:crypto";
import type { ServerEnv } from "@/env/schema";

/** HMAC-SHA256 hex of `value` keyed with `secret`. */
export function hmacHex(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

/** Keyed hash of a client IP. Hash immediately: raw IPs are never stored or logged. */
export function hashIp(ip: string, secret: string): string {
  return hmacHex(ip.trim(), secret);
}

/**
 * The client IP from proxy headers: Vercel's own header first (set by the platform),
 * then the first `x-forwarded-for` entry, then `x-real-ip`. Null when absent.
 */
export function clientIpFrom(headers: Headers): string | null {
  for (const name of ["x-vercel-forwarded-for", "x-forwarded-for"]) {
    const first = headers.get(name)?.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || null;
}

// Outside production a missing secret is replaced by a random one per process:
// hashes stay unlinkable (nothing to leak), they just do not survive a restart.
let processSecret: string | undefined;

/** The HMAC secret for IPs and rate-limit keys. Production must configure one. */
export function resolveHashSecret(env: ServerEnv): string {
  if (env.IP_HASH_SECRET) return env.IP_HASH_SECRET;
  if (env.VERCEL_ENV === "production") {
    throw new Error("IP_HASH_SECRET is required in production");
  }
  processSecret ??= randomBytes(32).toString("hex");
  return processSecret;
}
