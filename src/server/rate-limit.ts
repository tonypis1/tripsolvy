import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import type { ServerEnv } from "@/env/schema";
import { describeError } from "@/server/log";

/** Resolves true when the request may proceed, false when the key is over its limit. */
export type RateLimiter = (key: string) => Promise<boolean>;

/** Sliding window per key (`ip:<hmac>` or `email:<hmac>`). */
export const RATE_LIMIT = { requests: 5, windowMs: 10 * 60_000 } as const;

// The in-memory fallback forgets the oldest keys beyond this size.
const MEMORY_MAX_KEYS = 10_000;

/** Process-local sliding window: local development and e2e only (never production). */
export function createMemoryRateLimiter({
  now = Date.now,
}: { now?: () => number } = {}): RateLimiter {
  const hits = new Map<string, number[]>();
  return async (key) => {
    const t = now();
    const recent = (hits.get(key) ?? []).filter(
      (at) => at > t - RATE_LIMIT.windowMs,
    );
    const allowed = recent.length < RATE_LIMIT.requests;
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

export type RateLimiterDeps = {
  /** Builds the Upstash limiter (injected in tests). */
  createUpstash?: (config: { url: string; token: string }) => UpstashLike;
  /** Receives the scrubbed fail-open notice. Defaults to console.error. */
  log?: (message: string) => void;
};

function defaultUpstash({ url, token }: { url: string; token: string }) {
  return new Ratelimit({
    redis: new Redis({ url, token, enableTelemetry: false }),
    limiter: Ratelimit.slidingWindow(RATE_LIMIT.requests, "10 m"),
    prefix: "waitlist",
    // On a slow Redis the request passes after 1 s (fail open, see below).
    timeout: 1000,
    analytics: false,
    enableTelemetry: false,
  });
}

/**
 * Upstash sliding window (5 per 10 minutes per key) when Upstash is configured, under
 * either variable naming; otherwise an in-memory fallback, refused in production.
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
    return createMemoryRateLimiter();
  }

  const upstash = (deps.createUpstash ?? defaultUpstash)({ url, token });
  const log = deps.log ?? ((message: string) => console.error(message));
  return async (key) => {
    try {
      return (await upstash.limit(key)).success;
    } catch (error) {
      log(
        `[rate-limit] Upstash unavailable, allowing: ${describeError(error)}`,
      );
      return true;
    }
  };
}
