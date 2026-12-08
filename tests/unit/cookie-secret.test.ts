import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/env/schema";
import { resolveCookieSecret } from "@/server/cookie-secret";

describe("resolveCookieSecret", () => {
  it("returns the configured secret", () => {
    const env = parseServerEnv({
      NODE_ENV: "development",
      COOKIE_SECRET: "configured",
    });
    expect(resolveCookieSecret(env)).toBe("configured");
  });

  it("returns a fixed dev fallback off Vercel", () => {
    const env = parseServerEnv({ NODE_ENV: "development" });
    const secret = resolveCookieSecret(env);
    expect(secret).toContain("dev-only");
    expect(resolveCookieSecret(env)).toBe(secret);
  });

  it("throws on Vercel without a secret", () => {
    const env = parseServerEnv({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
    });
    expect(() => resolveCookieSecret(env)).toThrow("COOKIE_SECRET");
  });
});
