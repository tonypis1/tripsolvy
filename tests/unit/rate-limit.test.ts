import { describe, expect, it, vi } from "vitest";
import type { ServerEnv } from "@/env/server";
import {
  createMemoryRateLimiter,
  createRateLimiter,
  RATE_LIMITS,
} from "@/server/rate-limit";

const MINUTE = 60_000;

const env = (overrides: Partial<ServerEnv> = {}) =>
  ({ NODE_ENV: "test", EMAIL_TRANSPORT: "log", ...overrides }) as ServerEnv;

describe("RATE_LIMITS", () => {
  it("is 20 per 10 minutes per IP and 5 per 10 minutes per email", () => {
    expect(RATE_LIMITS).toEqual({
      ip: { requests: 20, windowMs: 10 * MINUTE },
      email: { requests: 5, windowMs: 10 * MINUTE },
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

describe("createRateLimiter", () => {
  it("falls back to memory outside production: 5 per email key, 20 per IP key", async () => {
    const limit = createRateLimiter(env());
    for (let i = 0; i < 5; i += 1) expect(await limit("email:x")).toBe(true);
    expect(await limit("email:x")).toBe(false);
    for (let i = 0; i < 20; i += 1) expect(await limit("ip:x")).toBe(true);
    expect(await limit("ip:x")).toBe(false);
  });

  it("refuses to fall back to memory in production", () => {
    expect(() => createRateLimiter(env({ VERCEL_ENV: "production" }))).toThrow(
      /Upstash/,
    );
  });

  it("uses Upstash when configured (either variable naming), one limiter per key kind", async () => {
    const limits: Record<number, string[]> = {};
    const make = vi.fn((config: { requests: number }) => ({
      limit: async (key: string) => {
        (limits[config.requests] ??= []).push(key);
        return { success: !key.endsWith("no") };
      },
    }));
    const limit = createRateLimiter(
      env({
        KV_REST_API_URL: "https://eu.upstash.example",
        KV_REST_API_TOKEN: "t",
      }),
      { createUpstash: make },
    );
    expect(await limit("email:yes")).toBe(true);
    expect(await limit("email:no")).toBe(false);
    expect(await limit("ip:yes")).toBe(true);
    expect(make).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://eu.upstash.example",
        token: "t",
        requests: 5,
        prefix: "waitlist:email",
      }),
    );
    expect(make).toHaveBeenCalledWith(
      expect.objectContaining({ requests: 20, prefix: "waitlist:ip" }),
    );
    expect(limits[5]).toEqual(["email:yes", "email:no"]);
    expect(limits[20]).toEqual(["ip:yes"]);
  });

  it("fails open with a scrubbed log line when Upstash errors", async () => {
    const log = vi.fn();
    const failure = Object.assign(
      new Error("connect ECONNREFUSED with key email:secret-key"),
      { name: "UpstashError" },
    );
    const limit = createRateLimiter(
      env({
        UPSTASH_REDIS_REST_URL: "https://eu.upstash.example",
        UPSTASH_REDIS_REST_TOKEN: "t",
      }),
      {
        createUpstash: () => ({
          limit: async () => {
            throw failure;
          },
        }),
        log,
      },
    );
    expect(await limit("email:secret-key")).toBe(true);
    expect(log).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls[0]![0]);
    expect(line).toContain("UpstashError");
    expect(line).not.toContain("secret-key");
    expect(line).not.toContain("ECONNREFUSED");
  });
});
