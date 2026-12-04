import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import type { ServerEnv } from "@/env/schema";
import { describeError } from "@/server/log";

/** Resolves true when the request may proceed, false when the key is over its limit. */
export type RateLimiter = (key: string) => Promise<boolean>;

/**
 * Sliding windows per key. IPs get more room than emails: several people can share
 * one IP (offices, mobile carriers, NAT), while one address needs few attempts.
 */
export const RATE_LIMITS = {
  ip: { requests: 20, windowMs: 10 * 60_000 },
  email: { requests: 5, windowMs: 10 * 60_000 },
} as const;

type Kind = keyof typeof RATE_LIMITS;

// Keys look like `ip:<hmac>` or `email:<hmac>`; anything else counts as email (strict).
const kindOf = (key: string): Kind => (key.startsWith("ip:") ? "ip" : "email");

// The in-memory fallback forgets the oldest keys beyond this size.
const MEMORY_MAX_KEYS = 10_000;

/** Process-local sliding window: local development and e2e only (never production). */
export function createMemoryRateLimiter({
  requests,
  windowMs = 10 * 60_000,
  now = Date.now,
}: {
  requests: number;
  windowMs?: number;
  now?: () => number;
}): RateLimiter {
  const hits = new Map<string, number[]>();
  return async (key) => {
    const t = now();
    const recent = (hits.get(key) ?? []).filter((at) => at > t - windowMs);
    const allowed = recent.length < requests;
    if (allowed) recent.push(t);
    hits.delete(key);
    hits.set(key, recent);
    if (hits.size > MEMORY_MAX_KEYS) {
      const oldest = hits.keys().next().value;
      if (oldest !== undefined) hits.delete(oldest);
    }
    return allowed;
  };
}

type UpstashLike = { limit(key: string): Promise<{ success: boolean }> };

type UpstashConfig = {
  url: string;
  token: string;
  requests: number;
  prefix: string;
};

export type RateLimiterDeps = {
  /** Builds one Upstash limiter per key kind (injected in tests). */
  createUpstash?: (config: UpstashConfig) => UpstashLike;
  /** Receives the scrubbed fail-open notice. Defaults to console.error. */
  log?: (message: string) => void;
};

function defaultUpstash({ url, token, requests, prefix }: UpstashConfig) {
  return new Ratelimit({
    redis: new Redis({ url, token, enableTelemetry: false }),
    limiter: Ratelimit.slidingWindow(requests, "10 m"),
    prefix,
    // On a slow Redis the request passes after 1 s (fail open, see below).
    timeout: 1000,
    analytics: false,
    enableTelemetry: false,
  });
}

/**
 * Upstash sliding windows (RATE_LIMITS) when Upstash is configured, under either
 * variable naming; otherwise in-memory fallbacks, refused in production.
 *
 * Fail-open: if Upstash errors, the request is allowed and one scrubbed line is
 * logged. A Redis outage must not take the waitlist down; the honeypot, the
 * per-email send cap and the cooldown still bound abuse in the meantime.
 */
export function createRateLimiter(
  env: ServerEnv,
  deps: RateLimiterDeps = {},
): RateLimiter {
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;

  if (!url || !token) {
    if (env.VERCEL_ENV === "production") {
      throw new Error("Upstash Redis is not configured in production");
    }
    const memory = {
      ip: createMemoryRateLimiter(RATE_LIMITS.ip),
      email: createMemoryRateLimiter(RATE_LIMITS.email),
    };
    return (key) => memory[kindOf(key)](key);
  }

  const create = deps.createUpstash ?? defaultUpstash;
  const upstash = {
    ip: create({
      url,
      token,
      requests: RATE_LIMITS.ip.requests,
      prefix: "waitlist:ip",
    }),
    email: create({
      url,
      token,
      requests: RATE_LIMITS.email.requests,
      prefix: "waitlist:email",
    }),
  };
  const log = deps.log ?? ((message: string) => console.error(message));
  return async (key) => {
    try {
      return (await upstash[kindOf(key)].limit(key)).success;
    } catch (error) {
      log(
        `[rate-limit] Upstash unavailable, allowing: ${describeError(error)}`,
      );
      return true;
    }
  };
}
