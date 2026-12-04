import { describe, expect, it, vi } from "vitest";
import type { ServerEnv } from "@/env/server";
import {
  createMemoryRateLimiter,
  createRateLimiter,
  RATE_LIMIT,
} from "@/server/rate-limit";

const MINUTE = 60_000;

const env = (overrides: Partial<ServerEnv> = {}) =>
  ({ NODE_ENV: "test", EMAIL_TRANSPORT: "log", ...overrides }) as ServerEnv;

describe("RATE_LIMIT", () => {
  it("is 5 requests per 10 minutes per key", () => {
    expect(RATE_LIMIT).toEqual({ requests: 5, windowMs: 10 * MINUTE });
  });
});

describe("createMemoryRateLimiter", () => {
  it("allows 5 requests and refuses the 6th within 10 minutes", async () => {
    let now = 0;
    const limit = createMemoryRateLimiter({ now: () => now });
    for (let i = 0; i < 5; i += 1) {
      expect(await limit("ip:a")).toBe(true);
      now += MINUTE;
    }
    expect(await limit("ip:a")).toBe(false);
  });

  it("slides: a slot frees up once the oldest request leaves the window", async () => {
    let now = 0;
    const limit = createMemoryRateLimiter({ now: () => now });
    for (let i = 0; i < 5; i += 1) await limit("ip:a");
    now = 10 * MINUTE - 1;
    expect(await limit("ip:a")).toBe(false);
    now = 10 * MINUTE + 1;
    expect(await limit("ip:a")).toBe(true);
  });

  it("counts keys independently", async () => {
    const limit = createMemoryRateLimiter({ now: () => 0 });
    for (let i = 0; i < 5; i += 1) await limit("ip:a");
    expect(await limit("ip:a")).toBe(false);
    expect(await limit("ip:b")).toBe(true);
  });
});

describe("createRateLimiter", () => {
  it("falls back to memory outside production when Upstash is not configured", async () => {
    const limit = createRateLimiter(env());
    for (let i = 0; i < 5; i += 1) expect(await limit("email:x")).toBe(true);
    expect(await limit("email:x")).toBe(false);
  });

  it("refuses to fall back to memory in production", () => {
    expect(() => createRateLimiter(env({ VERCEL_ENV: "production" }))).toThrow(
      /Upstash/,
    );
  });

  it("uses Upstash when configured (either variable naming)", async () => {
    const limitFn = vi.fn(async (key: string) => ({ success: key !== "no" }));
    const make = vi.fn(() => ({ limit: limitFn }));
    const limit = createRateLimiter(
      env({
        KV_REST_API_URL: "https://eu.upstash.example",
        KV_REST_API_TOKEN: "t",
      }),
      { createUpstash: make },
    );
    expect(await limit("yes")).toBe(true);
    expect(await limit("no")).toBe(false);
    expect(make).toHaveBeenCalledWith({
      url: "https://eu.upstash.example",
      token: "t",
    });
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
