import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { brand } from "@/config/brand";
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

describe("parseServerEnv beta app switches", () => {
  const prod = { NODE_ENV: "production", VERCEL_ENV: "production" } as const;

  it("defaults BETA_APP_ENABLED to false", () => {
    expect(parseServerEnv({ NODE_ENV: "development" }).BETA_APP_ENABLED).toBe(
      "false",
    );
  });

  it("rejects a BETA_APP_ENABLED value that is not true or false", () => {
    const error = catchError(() =>
      parseServerEnv({ NODE_ENV: "development", BETA_APP_ENABLED: "yes" }),
    );
    expect((error as EnvError).variables).toContain("BETA_APP_ENABLED");
  });

  it("defaults FOUNDER_ALERT_EMAIL to the support address, empty counts as unset", () => {
    expect(
      parseServerEnv({ NODE_ENV: "development" }).FOUNDER_ALERT_EMAIL,
    ).toBe(brand.supportEmail);
    expect(
      parseServerEnv({ NODE_ENV: "development", FOUNDER_ALERT_EMAIL: "" })
        .FOUNDER_ALERT_EMAIL,
    ).toBe(brand.supportEmail);
    expect(
      parseServerEnv({
        NODE_ENV: "development",
        FOUNDER_ALERT_EMAIL: "me@example.com",
      }).FOUNDER_ALERT_EMAIL,
    ).toBe("me@example.com");
  });

  it("rejects an invalid FOUNDER_ALERT_EMAIL", () => {
    const error = catchError(() =>
      parseServerEnv({ NODE_ENV: "development", FOUNDER_ALERT_EMAIL: "nope" }),
    );
    expect((error as EnvError).variables).toContain("FOUNDER_ALERT_EMAIL");
  });

  it("defaults AUTH_MODE to stub locally", () => {
    expect(parseServerEnv({ NODE_ENV: "development" }).AUTH_MODE).toBe("stub");
  });

  it("defaults AUTH_MODE to clerk when a Clerk secret key is set", () => {
    expect(
      parseServerEnv({ NODE_ENV: "development", CLERK_SECRET_KEY: "sk_test" })
        .AUTH_MODE,
    ).toBe("clerk");
  });

  it("defaults AUTH_MODE to clerk on Vercel", () => {
    expect(
      parseServerEnv({ NODE_ENV: "production", VERCEL_ENV: "preview" })
        .AUTH_MODE,
    ).toBe("clerk");
    expect(
      parseServerEnv({ NODE_ENV: "production", VERCEL: "1" }).AUTH_MODE,
    ).toBe("clerk");
  });

  it("refuses AUTH_MODE=stub when VERCEL is set", () => {
    const error = catchError(() =>
      parseServerEnv({
        NODE_ENV: "production",
        VERCEL: "1",
        AUTH_MODE: "stub",
      }),
    );
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).variables).toEqual(["AUTH_MODE"]);
  });

  it("refuses AUTH_MODE=stub when VERCEL_ENV is set", () => {
    const error = catchError(() =>
      parseServerEnv({
        NODE_ENV: "production",
        VERCEL_ENV: "preview",
        AUTH_MODE: "stub",
      }),
    );
    expect((error as EnvError).variables).toEqual(["AUTH_MODE"]);
  });

  it("requires COOKIE_SECRET on a Vercel preview when the beta app is enabled", () => {
    const error = catchError(() =>
      parseServerEnv({
        NODE_ENV: "production",
        VERCEL_ENV: "preview",
        BETA_APP_ENABLED: "true",
        CLERK_SECRET_KEY: "sk_test_x",
        NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
      }),
    );
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).variables).toEqual(["COOKIE_SECRET"]);
  });

  it("requires both Clerk keys on a Vercel preview when the beta app is enabled", () => {
    const error = catchError(() =>
      parseServerEnv({
        NODE_ENV: "production",
        VERCEL_ENV: "preview",
        BETA_APP_ENABLED: "true",
        COOKIE_SECRET: "cookie",
      }),
    );
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).variables).toEqual([
      "CLERK_SECRET_KEY",
      "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    ]);
  });

  it("accepts a Vercel preview with the beta app enabled and all app secrets", () => {
    const result = parseServerEnv({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      BETA_APP_ENABLED: "true",
      COOKIE_SECRET: "cookie",
      CLERK_SECRET_KEY: "sk_test_x",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
    });
    expect(result.AUTH_MODE).toBe("clerk");
  });

  it("does not require the Clerk keys on a preview while the beta app is off", () => {
    const result = parseServerEnv({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
    });
    expect(result.CLERK_SECRET_KEY).toBeUndefined();
  });

  it("does not require COOKIE_SECRET locally when the beta app is enabled", () => {
    const result = parseServerEnv({
      NODE_ENV: "development",
      BETA_APP_ENABLED: "true",
    });
    expect(result.COOKIE_SECRET).toBeUndefined();
  });

  it("requires COOKIE_SECRET in production when the beta app is enabled", () => {
    const error = catchError(() =>
      parseServerEnv({
        ...prod,
        ...productionSecrets,
        BETA_APP_ENABLED: "true",
        STRIPE_SECRET_KEY: "sk_test_x",
        STRIPE_WEBHOOK_SECRET: "whsec_x",
        ANTHROPIC_API_KEY: "sk-ant-test",
        CLERK_SECRET_KEY: "sk_test_x",
        NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
      }),
    );
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).variables).toEqual(["COOKIE_SECRET"]);
  });

  it("accepts production with the beta app enabled and the app secrets", () => {
    const result = parseServerEnv({
      ...prod,
      ...productionSecrets,
      BETA_APP_ENABLED: "true",
      STRIPE_SECRET_KEY: "sk_test_x",
      STRIPE_WEBHOOK_SECRET: "whsec_x",
      COOKIE_SECRET: "cookie",
      ANTHROPIC_API_KEY: "sk-ant-test",
      CLERK_SECRET_KEY: "sk_test_x",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
    });
    expect(result.BETA_APP_ENABLED).toBe("true");
  });

  it("requires the Clerk keys in production with the beta app enabled", () => {
    const error = catchError(() =>
      parseServerEnv({
        ...prod,
        ...productionSecrets,
        BETA_APP_ENABLED: "true",
        STRIPE_SECRET_KEY: "sk_test_x",
        STRIPE_WEBHOOK_SECRET: "whsec_x",
        COOKIE_SECRET: "cookie",
        ANTHROPIC_API_KEY: "sk-ant-test",
      }),
    );
    expect((error as EnvError).variables).toEqual([
      "CLERK_SECRET_KEY",
      "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    ]);
  });

  it("requires ANTHROPIC_API_KEY in production with the beta app enabled", () => {
    const error = catchError(() =>
      parseServerEnv({
        ...prod,
        ...productionSecrets,
        BETA_APP_ENABLED: "true",
        STRIPE_SECRET_KEY: "sk_test_x",
        STRIPE_WEBHOOK_SECRET: "whsec_x",
        COOKIE_SECRET: "cookie",
        CLERK_SECRET_KEY: "sk_test_x",
        NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
      }),
    );
    expect((error as EnvError).variables).toEqual(["ANTHROPIC_API_KEY"]);
  });

  it("requires the Stripe secrets in production with the beta app enabled", () => {
    const error = catchError(() =>
      parseServerEnv({
        ...prod,
        ...productionSecrets,
        BETA_APP_ENABLED: "true",
        COOKIE_SECRET: "cookie",
        ANTHROPIC_API_KEY: "sk-ant-test",
        CLERK_SECRET_KEY: "sk_test_x",
        NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
      }),
    );
    expect((error as EnvError).variables).toEqual([
      "STRIPE_SECRET_KEY",
      "STRIPE_WEBHOOK_SECRET",
    ]);
  });

  it("accepts only Stripe test keys (sk_test_ or rk_test_)", () => {
    for (const key of ["sk_live_x", "rk_live_x", "pk_test_x", "whatever"]) {
      const error = catchError(() =>
        parseServerEnv({ STRIPE_SECRET_KEY: key }),
      );
      expect(error).toBeInstanceOf(EnvError);
      expect((error as EnvError).variables).toEqual(["STRIPE_SECRET_KEY"]);
    }
    expect(
      parseServerEnv({ STRIPE_SECRET_KEY: "sk_test_x" }).STRIPE_SECRET_KEY,
    ).toBe("sk_test_x");
    expect(
      parseServerEnv({ STRIPE_SECRET_KEY: "rk_test_x" }).STRIPE_SECRET_KEY,
    ).toBe("rk_test_x");
  });

  it("defaults STRIPE_PROVIDER to fake locally and stripe on Vercel, never fake on Vercel", () => {
    expect(parseServerEnv({}).STRIPE_PROVIDER).toBe("fake");
    expect(parseServerEnv({ VERCEL_ENV: "preview" }).STRIPE_PROVIDER).toBe(
      "stripe",
    );
    const error = catchError(() =>
      parseServerEnv({ VERCEL_ENV: "preview", STRIPE_PROVIDER: "fake" }),
    );
    expect((error as EnvError).variables).toEqual(["STRIPE_PROVIDER"]);
  });

  it("does not require ANTHROPIC_API_KEY on a preview with the beta app enabled", () => {
    const result = parseServerEnv({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      BETA_APP_ENABLED: "true",
      COOKIE_SECRET: "cookie",
      CLERK_SECRET_KEY: "sk_test_x",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
    });
    expect(result.ANTHROPIC_API_KEY).toBeUndefined();
    expect(result.AI_PROVIDER).toBe("anthropic");
  });

  it("defaults AI_PROVIDER to fake locally and anthropic on Vercel", () => {
    expect(parseServerEnv({ NODE_ENV: "development" }).AI_PROVIDER).toBe(
      "fake",
    );
    expect(
      parseServerEnv({ NODE_ENV: "production", VERCEL: "1" }).AI_PROVIDER,
    ).toBe("anthropic");
    expect(
      parseServerEnv({ NODE_ENV: "production", VERCEL_ENV: "preview" })
        .AI_PROVIDER,
    ).toBe("anthropic");
  });

  it("accepts AI_PROVIDER=anthropic locally and rejects unknown values", () => {
    expect(
      parseServerEnv({ NODE_ENV: "development", AI_PROVIDER: "anthropic" })
        .AI_PROVIDER,
    ).toBe("anthropic");
    const error = catchError(() =>
      parseServerEnv({ NODE_ENV: "development", AI_PROVIDER: "openai" }),
    );
    expect((error as EnvError).variables).toEqual(["AI_PROVIDER"]);
  });

  it("refuses AI_PROVIDER=fake on Vercel", () => {
    for (const vercel of [
      { VERCEL: "1" },
      { VERCEL_ENV: "preview" },
    ] as const) {
      const error = catchError(() =>
        parseServerEnv({
          NODE_ENV: "production",
          ...vercel,
          AI_PROVIDER: "fake",
        }),
      );
      expect(error).toBeInstanceOf(EnvError);
      expect((error as EnvError).variables).toEqual(["AI_PROVIDER"]);
    }
  });

  it("defaults PLACES_PROVIDER and WEATHER_PROVIDER to fake locally and the real ones on Vercel", () => {
    const local = parseServerEnv({ NODE_ENV: "development" });
    expect(local.PLACES_PROVIDER).toBe("fake");
    expect(local.WEATHER_PROVIDER).toBe("fake");
    for (const vercel of [
      { VERCEL: "1" },
      { VERCEL_ENV: "preview" },
    ] as const) {
      const result = parseServerEnv({ NODE_ENV: "production", ...vercel });
      expect(result.PLACES_PROVIDER).toBe("osm");
      expect(result.WEATHER_PROVIDER).toBe("metno");
    }
  });

  it("accepts the real places and weather providers locally and rejects unknown values", () => {
    const result = parseServerEnv({
      NODE_ENV: "development",
      PLACES_PROVIDER: "osm",
      WEATHER_PROVIDER: "metno",
    });
    expect(result.PLACES_PROVIDER).toBe("osm");
    expect(result.WEATHER_PROVIDER).toBe("metno");
    const error = catchError(() =>
      parseServerEnv({
        NODE_ENV: "development",
        PLACES_PROVIDER: "google",
        WEATHER_PROVIDER: "owm",
      }),
    );
    expect((error as EnvError).variables).toEqual([
      "PLACES_PROVIDER",
      "WEATHER_PROVIDER",
    ]);
  });

  it("refuses the fake places and weather providers on Vercel", () => {
    for (const vercel of [
      { VERCEL: "1" },
      { VERCEL_ENV: "preview" },
    ] as const) {
      const error = catchError(() =>
        parseServerEnv({
          NODE_ENV: "production",
          ...vercel,
          PLACES_PROVIDER: "fake",
          WEATHER_PROVIDER: "fake",
        }),
      );
      expect(error).toBeInstanceOf(EnvError);
      expect((error as EnvError).variables).toEqual([
        "PLACES_PROVIDER",
        "WEATHER_PROVIDER",
      ]);
    }
  });

  it("defaults OVERPASS_URL to the public instance and validates overrides", () => {
    expect(parseServerEnv({ NODE_ENV: "development" }).OVERPASS_URL).toBe(
      "https://overpass-api.de/api/interpreter",
    );
    expect(
      parseServerEnv({
        NODE_ENV: "development",
        OVERPASS_URL: "https://overpass.example/api/interpreter",
      }).OVERPASS_URL,
    ).toBe("https://overpass.example/api/interpreter");
    const error = catchError(() =>
      parseServerEnv({ NODE_ENV: "development", OVERPASS_URL: "not a url" }),
    );
    expect((error as EnvError).variables).toEqual(["OVERPASS_URL"]);
  });

  it("PHOTO_OPT_IN_ENABLED defaults to false and needs a Blob store when true", () => {
    expect(
      parseServerEnv({ NODE_ENV: "development" }).PHOTO_OPT_IN_ENABLED,
    ).toBe("false");
    const error = catchError(() =>
      parseServerEnv({ NODE_ENV: "development", PHOTO_OPT_IN_ENABLED: "true" }),
    );
    expect((error as EnvError).variables).toEqual(["PHOTO_OPT_IN_ENABLED"]);
    expect(
      parseServerEnv({
        NODE_ENV: "development",
        PHOTO_OPT_IN_ENABLED: "true",
        BLOB_STORE_ID: "store_123",
      }).PHOTO_OPT_IN_ENABLED,
    ).toBe("true");
  });

  it("succeeds in production with the beta app switch unset", () => {
    const result = parseServerEnv({ ...prod, ...productionSecrets });
    expect(result.BETA_APP_ENABLED).toBe("false");
    expect(result.COOKIE_SECRET).toBeUndefined();
  });

  it("enforces the app-required list only in production with the beta app on", () => {
    const options = {
      productionRequired: [],
      appProductionRequired: ["CRON_SECRET"],
    } as const;
    expect(
      catchError(() =>
        parseServerEnv({ ...prod, COOKIE_SECRET: "c" }, options),
      ),
    ).toBeUndefined();
    const error = catchError(() =>
      parseServerEnv(
        {
          ...prod,
          BETA_APP_ENABLED: "true",
          COOKIE_SECRET: "c",
          CLERK_SECRET_KEY: "sk_test_x",
          NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
        },
        options,
      ),
    );
    expect((error as EnvError).variables).toEqual(["CRON_SECRET"]);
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
