import { describe, expect, it, vi } from "vitest";
import type { ServerEnv } from "@/env/server";
import {
  createMemoryRateLimiter,
  createRateLimiters,
  RATE_POLICIES,
} from "@/server/rate-limit";

const MINUTE = 60_000;

const env = (overrides: Partial<ServerEnv> = {}) =>
  ({ NODE_ENV: "test", EMAIL_TRANSPORT: "log", ...overrides }) as ServerEnv;

describe("RATE_POLICIES", () => {
  it("holds the named policies", () => {
    expect(RATE_POLICIES).toEqual({
      waitlistIp: { requests: 20, window: "10 m", failClosed: false },
      waitlistEmail: { requests: 5, window: "10 m", failClosed: false },
      aiUser: { requests: 10, window: "10 m", failClosed: true },
      aiAnonIp: { requests: 2, window: "24 h", failClosed: true },
      inviteIp: { requests: 5, window: "10 m", failClosed: true },
    });
  });
});

describe("createMemoryRateLimiter", () => {
  it("allows 5 requests and refuses the 6th within 10 minutes", async () => {
    let now = 0;
    const limit = createMemoryRateLimiter({ requests: 5, now: () => now });
    for (let i = 0; i < 5; i += 1) {
      expect(await limit("email:a")).toBe(true);
      now += MINUTE;
    }
    expect(await limit("email:a")).toBe(false);
  });

  it("slides: a slot frees up once the oldest request leaves the window", async () => {
    let now = 0;
    const limit = createMemoryRateLimiter({ requests: 5, now: () => now });
    for (let i = 0; i < 5; i += 1) await limit("email:a");
    now = 10 * MINUTE - 1;
    expect(await limit("email:a")).toBe(false);
    now = 10 * MINUTE + 1;
    expect(await limit("email:a")).toBe(true);
  });

  it("counts keys independently", async () => {
    const limit = createMemoryRateLimiter({ requests: 5, now: () => 0 });
    for (let i = 0; i < 5; i += 1) await limit("email:a");
    expect(await limit("email:a")).toBe(false);
    expect(await limit("email:b")).toBe(true);
  });
});

describe("createRateLimiters", () => {
  const upstashEnv = () =>
    env({
      KV_REST_API_URL: "https://eu.upstash.example",
      KV_REST_API_TOKEN: "t",
    });

  it("falls back to memory outside production with the policy limits", async () => {
    const limit = createRateLimiters(env());
    for (let i = 0; i < 5; i += 1)
      expect(await limit("waitlistEmail", "email:x")).toBe(true);
    expect(await limit("waitlistEmail", "email:x")).toBe(false);
    for (let i = 0; i < 20; i += 1)
      expect(await limit("waitlistIp", "ip:x")).toBe(true);
    expect(await limit("waitlistIp", "ip:x")).toBe(false);
  });

  it("aiUser allows 10 and refuses the 11th; aiAnonIp allows 2", async () => {
    const limit = createRateLimiters(env());
    for (let i = 0; i < 10; i += 1)
      expect(await limit("aiUser", "u1")).toBe(true);
    expect(await limit("aiUser", "u1")).toBe(false);
    expect(await limit("aiAnonIp", "ip1")).toBe(true);
    expect(await limit("aiAnonIp", "ip1")).toBe(true);
    expect(await limit("aiAnonIp", "ip1")).toBe(false);
  });

  it("never shares counters between policies for the same key", async () => {
    const limit = createRateLimiters(env());
    for (let i = 0; i < 5; i += 1) await limit("inviteIp", "same");
    expect(await limit("inviteIp", "same")).toBe(false);
    expect(await limit("aiUser", "same")).toBe(true);
  });

  it("refuses to fall back to memory in production", () => {
    expect(() => createRateLimiters(env({ VERCEL_ENV: "production" }))).toThrow(
      /Upstash/,
    );
  });

  it("uses Upstash when configured, one namespaced limiter per policy", async () => {
    const seen: Record<string, string[]> = {};
    const make = vi.fn(
      (config: { prefix: string; requests: number; window: string }) => ({
        limit: async (key: string) => {
          (seen[config.prefix] ??= []).push(key);
          return { success: !key.endsWith("no") };
        },
      }),
    );
    const limit = createRateLimiters(upstashEnv(), { createUpstash: make });
    expect(await limit("waitlistEmail", "email:yes")).toBe(true);
    expect(await limit("waitlistEmail", "email:no")).toBe(false);
    expect(await limit("aiAnonIp", "ip:yes")).toBe(true);
    expect(make).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://eu.upstash.example",
        token: "t",
        requests: 5,
        window: "10 m",
        prefix: "rl:waitlistEmail",
      }),
    );
    expect(make).toHaveBeenCalledWith(
      expect.objectContaining({
        requests: 2,
        window: "24 h",
        prefix: "rl:aiAnonIp",
      }),
    );
    expect(seen["rl:waitlistEmail"]).toEqual(["email:yes", "email:no"]);
    expect(seen["rl:aiAnonIp"]).toEqual(["ip:yes"]);
  });

  it("treats an Upstash timeout pass like an error: fail-closed policies refuse", async () => {
    const log = vi.fn();
    const limit = createRateLimiters(upstashEnv(), {
      createUpstash: () => ({
        limit: async () => ({ success: true, reason: "timeout" as const }),
      }),
      log,
    });
    expect(await limit("inviteIp", "k")).toBe(false);
    expect(await limit("aiUser", "k")).toBe(false);
    expect(await limit("waitlistIp", "k")).toBe(true);
    expect(String(log.mock.calls[0]![0])).toContain("refusing");
  });

  describe("on an Upstash error", () => {
    const failure = Object.assign(
      new Error("connect ECONNREFUSED with key email:secret-key"),
      { name: "UpstashError" },
    );
    const failing = () => {
      const log = vi.fn();
      const limit = createRateLimiters(upstashEnv(), {
        createUpstash: () => ({
          limit: async () => {
            throw failure;
          },
        }),
        log,
      });
      return { limit, log };
    };

    it("fails open for waitlist policies with a scrubbed log line", async () => {
      const { limit, log } = failing();
      expect(await limit("waitlistIp", "email:secret-key")).toBe(true);
      expect(await limit("waitlistEmail", "email:secret-key")).toBe(true);
      expect(log).toHaveBeenCalledTimes(2);
      const line = String(log.mock.calls[0]![0]);
      expect(line).toContain("UpstashError");
      expect(line).toContain("allowing");
      expect(line).not.toContain("secret-key");
      expect(line).not.toContain("ECONNREFUSED");
    });

    it("fails closed for ai and invite policies, logging a scrubbed line", async () => {
      const { limit, log } = failing();
      expect(await limit("aiUser", "secret-key")).toBe(false);
      expect(await limit("aiAnonIp", "secret-key")).toBe(false);
      // A Redis outage must not open invite-code brute force.
      expect(await limit("inviteIp", "secret-key")).toBe(false);
      expect(log).toHaveBeenCalledTimes(3);
      const line = String(log.mock.calls[0]![0]);
      expect(line).toContain("UpstashError");
      expect(line).toContain("refusing");
      expect(line).not.toContain("secret-key");
      expect(line).not.toContain("ECONNREFUSED");
    });
  });
});
