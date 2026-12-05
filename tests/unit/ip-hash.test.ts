import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ServerEnv } from "@/env/server";
import {
  clientIpFrom,
  hashIp,
  hmacHex,
  resolveHashSecret,
} from "@/server/ip-hash";

const hmac = (value: string, secret: string) =>
  createHmac("sha256", secret).update(value).digest("hex");

describe("hmacHex / hashIp", () => {
  it("is HMAC-SHA256 hex with the secret, not a plain hash", () => {
    expect(hmacHex("anna@example.com", "s3cret")).toBe(
      hmac("anna@example.com", "s3cret"),
    );
    expect(hmacHex("x", "a")).not.toBe(hmacHex("x", "b"));
  });

  it("hashes the trimmed IP and never returns it", () => {
    const hashed = hashIp(" 203.0.113.7 ", "s3cret");
    expect(hashed).toBe(hmac("203.0.113.7", "s3cret"));
    expect(hashed).toMatch(/^[0-9a-f]{64}$/);
    expect(hashed).not.toContain("203.0.113.7");
  });
});

describe("clientIpFrom", () => {
  it("prefers Vercel's forwarded header", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for": "198.51.100.1",
      "x-forwarded-for": "203.0.113.7, 10.0.0.1",
    });
    expect(clientIpFrom(headers)).toBe("198.51.100.1");
  });

  it("takes the first x-forwarded-for entry", () => {
    const headers = new Headers({
      "x-forwarded-for": " 203.0.113.7 , 10.0.0.1",
    });
    expect(clientIpFrom(headers)).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip, then null", () => {
    expect(clientIpFrom(new Headers({ "x-real-ip": "192.0.2.4" }))).toBe(
      "192.0.2.4",
    );
    expect(clientIpFrom(new Headers())).toBeNull();
  });
});

describe("resolveHashSecret", () => {
  const env = (overrides: Partial<ServerEnv>) =>
    ({ NODE_ENV: "test", EMAIL_TRANSPORT: "log", ...overrides }) as ServerEnv;

  it("uses IP_HASH_SECRET when set", () => {
    expect(resolveHashSecret(env({ IP_HASH_SECRET: "abc" }))).toBe("abc");
  });

  it("refuses to run in production without a secret", () => {
    expect(() => resolveHashSecret(env({ VERCEL_ENV: "production" }))).toThrow(
      /IP_HASH_SECRET/,
    );
  });

  it("uses a random per-process secret elsewhere (stable within the process)", () => {
    const first = resolveHashSecret(env({}));
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(resolveHashSecret(env({}))).toBe(first);
  });
});
