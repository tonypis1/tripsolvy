import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EnvError } from "@/env/public";
import { parseServerEnv } from "@/env/server";
import { parsePublicEnv } from "@/env/schema";

function catchError(fn: () => unknown): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return undefined;
}

const productionSecrets = {
  DATABASE_URL: "postgres://user:pass@host/db",
  RESEND_API_KEY: "re_test",
  UPSTASH_REDIS_REST_URL: "https://redis.example.com",
  UPSTASH_REDIS_REST_TOKEN: "token",
  CRON_SECRET: "cron",
  IP_HASH_SECRET: "hash",
};

describe("parseServerEnv", () => {
  it("starts server.ts with the server-only marker", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../../src/env/server.ts", import.meta.url)),
      "utf8",
    );
    expect(source.startsWith('import "server-only";')).toBe(true);
  });

  it("defaults to the log transport and accepts no secrets outside production", () => {
    const result = parseServerEnv({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
    });
    expect(result.EMAIL_TRANSPORT).toBe("log");
    expect(result.RESEND_API_KEY).toBeUndefined();
  });

  it("defaults to resend on production and previews when a key is set", () => {
    for (const VERCEL_ENV of ["production", "preview"] as const) {
      const result = parseServerEnv({
        NODE_ENV: "production",
        VERCEL_ENV: "preview",
        RESEND_API_KEY: "re_x",
        ...(VERCEL_ENV === "production"
          ? { ...productionSecrets, VERCEL_ENV }
          : {}),
      });
      expect(result.EMAIL_TRANSPORT, VERCEL_ENV).toBe("resend");
    }
  });

  it("defaults to log locally or in development even with a key", () => {
    expect(
      parseServerEnv({ NODE_ENV: "development", RESEND_API_KEY: "re_x" })
        .EMAIL_TRANSPORT,
    ).toBe("log");
    expect(
      parseServerEnv({
        NODE_ENV: "development",
        VERCEL_ENV: "development",
        RESEND_API_KEY: "re_x",
      }).EMAIL_TRANSPORT,
    ).toBe("log");
  });

  it("requires every waitlist secret in production", () => {
    const error = catchError(() =>
      parseServerEnv({ NODE_ENV: "production", VERCEL_ENV: "production" }),
    );
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).variables).toEqual([
      "DATABASE_URL",
      "RESEND_API_KEY",
      "IP_HASH_SECRET",
      "CRON_SECRET",
      "UPSTASH_REDIS_REST_URL|KV_REST_API_URL",
      "UPSTASH_REDIS_REST_TOKEN|KV_REST_API_TOKEN",
    ]);
  });

  it("accepts the Upstash variables under the Vercel KV names in production", () => {
    const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, ...rest } =
      productionSecrets;
    void UPSTASH_REDIS_REST_URL;
    void UPSTASH_REDIS_REST_TOKEN;
    const result = parseServerEnv({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      ...rest,
      KV_REST_API_URL: "https://redis.example.com",
      KV_REST_API_TOKEN: "token",
    });
    expect(result.KV_REST_API_URL).toBe("https://redis.example.com");
    expect(result.EMAIL_TRANSPORT).toBe("resend");
  });

  it("does not require the waitlist secrets on previews", () => {
    const result = parseServerEnv({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
    });
    expect(result.DATABASE_URL).toBeUndefined();
  });

  it("enforces the production-required list when it is non-empty", () => {
    const error = catchError(() =>
      parseServerEnv(
        { NODE_ENV: "production", VERCEL_ENV: "production" },
        { productionRequired: ["RESEND_API_KEY", "CRON_SECRET"] },
      ),
    );
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).variables).toEqual([
      "RESEND_API_KEY",
      "CRON_SECRET",
    ]);
  });

  it("does not enforce the list outside production", () => {
    const result = parseServerEnv(
      { NODE_ENV: "production", VERCEL_ENV: "preview" },
      { productionRequired: ["RESEND_API_KEY"] },
    );
    expect(result.VERCEL_ENV).toBe("preview");
  });

  it("accepts a complete production environment with the resend transport", () => {
    const result = parseServerEnv({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      EMAIL_TRANSPORT: "resend",
      ...productionSecrets,
    });
    expect(result.EMAIL_TRANSPORT).toBe("resend");
  });

  it("treats empty strings as unset", () => {
    const result = parseServerEnv({
      NODE_ENV: "development",
      RESEND_API_KEY: "",
    });
    expect(result.RESEND_API_KEY).toBeUndefined();
  });

  it("rejects an invalid NODE_ENV", () => {
    const error = catchError(() => parseServerEnv({ NODE_ENV: "staging" }));
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).variables).toContain("NODE_ENV");
  });
});

describe("parsePublicEnv", () => {
  it("applies the EU PostHog host default", () => {
    const result = parsePublicEnv({
      NEXT_PUBLIC_SITE_URL: "https://example.com",
    });
    expect(result.NEXT_PUBLIC_SITE_URL).toBe("https://example.com");
    expect(result.NEXT_PUBLIC_POSTHOG_HOST).toBe("https://eu.i.posthog.com");
    expect(result.NEXT_PUBLIC_POSTHOG_KEY).toBeUndefined();
  });

  it("throws an EnvError naming a missing NEXT_PUBLIC_SITE_URL", () => {
    const error = catchError(() => parsePublicEnv({}));
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).variables).toEqual(["NEXT_PUBLIC_SITE_URL"]);
    expect((error as EnvError).message).toContain("NEXT_PUBLIC_SITE_URL");
  });

  it("throws an EnvError when NEXT_PUBLIC_SITE_URL is not a URL", () => {
    const error = catchError(() =>
      parsePublicEnv({ NEXT_PUBLIC_SITE_URL: "not a url" }),
    );
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).variables).toContain("NEXT_PUBLIC_SITE_URL");
  });
});
