import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import type { ServerEnv } from "@/env/schema";
import { describeError } from "@/server/log";

/** Resolves true when the request may proceed, false when the key is over its limit. */
export type RateLimiter = (key: string) => Promise<boolean>;

type Window = `${number} ${"m" | "h"}`;

/**
 * Named sliding-window policies. IPs get more room than emails: several people
 * can share one IP (offices, mobile carriers, NAT), while one address needs few
 * attempts. `failClosed` decides what an Upstash error does (see below): the AI
 * policies guard the budget and the invite policy guards codes against brute
 * force, so they refuse; the waitlist allows.
 */
export const RATE_POLICIES = {
  waitlistIp: { requests: 20, window: "10 m", failClosed: false },
  waitlistEmail: { requests: 5, window: "10 m", failClosed: false },
  aiUser: { requests: 10, window: "10 m", failClosed: true },
  aiAnonIp: { requests: 2, window: "24 h", failClosed: true },
  inviteIp: { requests: 5, window: "10 m", failClosed: true },
} as const satisfies Record<
  string,
  { requests: number; window: Window; failClosed: boolean }
>;

export type RatePolicy = keyof typeof RATE_POLICIES;

const POLICIES = Object.keys(RATE_POLICIES) as RatePolicy[];

const UNIT_MS = { m: 60_000, h: 3_600_000 } as const;

function windowMs(window: Window): number {
  const [amount, unit] = window.split(" ") as [string, keyof typeof UNIT_MS];
  return Number(amount) * UNIT_MS[unit];
}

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

type UpstashLike = {
  limit(key: string): Promise<{ success: boolean; reason?: string }>;
};

class UpstashTimeout extends Error {
  override name = "UpstashTimeout";
}

type UpstashConfig = {
  url: string;
  token: string;
  requests: number;
  window: Window;
  prefix: string;
};

export type RateLimiterDeps = {
  /** Builds one Upstash limiter per policy (injected in tests). */
  createUpstash?: (config: UpstashConfig) => UpstashLike;
  /** Receives the scrubbed error notice. Defaults to console.error. */
  log?: (message: string) => void;
};

function defaultUpstash({
  url,
  token,
  requests,
  window,
  prefix,
}: UpstashConfig) {
  return new Ratelimit({
    redis: new Redis({ url, token, enableTelemetry: false }),
    limiter: Ratelimit.slidingWindow(requests, window),
    prefix,
    // On a slow Redis Upstash answers success with reason "timeout" after 1 s;
    // createRateLimiters treats that as an error (per-policy failClosed flag).
    timeout: 1000,
    analytics: false,
    enableTelemetry: false,
  });
}

/**
 * One limiter per named policy (RATE_POLICIES); counters are namespaced per
 * policy so policies never share state. Upstash when configured, under either
 * variable naming; otherwise in-memory fallbacks, refused in production.
 *
 * On an Upstash error one scrubbed line is logged, then the policy's
 * `failClosed` flag decides: waitlist policies fail open (a Redis outage must
 * not take sign-up down; the honeypot, per-email send cap and cooldown still
 * bound abuse); the AI policies (budget) and `inviteIp` (invite-code brute
 * force) fail closed and the request is refused.
 */
export function createRateLimiters(
  env: ServerEnv,
  deps: RateLimiterDeps = {},
): (policy: RatePolicy, key: string) => Promise<boolean> {
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;

  if (!url || !token) {
    if (env.VERCEL_ENV === "production") {
      throw new Error("Upstash Redis is not configured in production");
    }
    const memory = Object.fromEntries(
      POLICIES.map((policy) => [
        policy,
        createMemoryRateLimiter({
          requests: RATE_POLICIES[policy].requests,
          windowMs: windowMs(RATE_POLICIES[policy].window),
        }),
      ]),
    ) as Record<RatePolicy, RateLimiter>;
    return (policy, key) => memory[policy](key);
  }

  const create = deps.createUpstash ?? defaultUpstash;
  const upstash = Object.fromEntries(
    POLICIES.map((policy) => [
      policy,
      create({
        url,
        token,
        requests: RATE_POLICIES[policy].requests,
        window: RATE_POLICIES[policy].window,
        prefix: `rl:${policy}`,
      }),
    ]),
  ) as Record<RatePolicy, UpstashLike>;
  const log = deps.log ?? ((message: string) => console.error(message));
  return async (policy, key) => {
    try {
      const result = await upstash[policy].limit(key);
      // On a timeout Upstash lets the request pass; route it through the error path
      // so fail-closed policies still refuse.
      if (result.reason === "timeout") throw new UpstashTimeout();
      return result.success;
    } catch (error) {
      const closed = RATE_POLICIES[policy].failClosed;
      log(
        `[rate-limit] Upstash unavailable for ${policy}, ${closed ? "refusing" : "allowing"}: ${describeError(error)}`,
      );
      return !closed;
    }
  };
}
