// Pure parsing, deliberately without the "server-only" marker so next.config.ts can
// validate the environment at build time. Import `serverEnv` / `publicEnv` elsewhere.
import { z } from "zod";
import { brand } from "../config/brand";

export class EnvError extends Error {
  readonly variables: string[];

  constructor(variables: string[], details: string[]) {
    super(
      `Invalid environment variables: ${variables.join(", ")}\n${details.join("\n")}`,
    );
    this.name = "EnvError";
    this.variables = variables;
  }
}

type Source = Record<string, string | undefined>;

// A required entry is one variable, or a list of alternatives where any one counts
// (the Vercel Marketplace Upstash integration injects the KV_* names; a manual
// Upstash setup uses UPSTASH_REDIS_*; @upstash/redis reads both).
type Requirement = keyof ServerEnv | readonly (keyof ServerEnv)[];

// Secrets that must be set when VERCEL_ENV === "production" (the waitlist uses them).
// Add a name here when its feature ships.
const PRODUCTION_REQUIRED: readonly Requirement[] = [
  "DATABASE_URL",
  "RESEND_API_KEY",
  "IP_HASH_SECRET",
  "CRON_SECRET",
  ["UPSTASH_REDIS_REST_URL", "KV_REST_API_URL"],
  ["UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_TOKEN"],
];

// Secrets that must be set when VERCEL_ENV === "production" AND BETA_APP_ENABLED is
// "true" (the closed-beta app uses them). Later tasks append their secrets here.
const APP_PRODUCTION_REQUIRED: readonly Requirement[] = [
  "COOKIE_SECRET",
  "CLERK_SECRET_KEY",
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "ANTHROPIC_API_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
];

const serverSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    // "1" on every Vercel build and function (system variable), unset locally.
    VERCEL: z.string().min(1).optional(),
    VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
    VERCEL_URL: z.string().min(1).optional(),
    VERCEL_PROJECT_PRODUCTION_URL: z.string().min(1).optional(),
    VERCEL_GIT_COMMIT_SHA: z.string().min(1).optional(),
    DATABASE_URL: z.string().min(1).optional(),
    RESEND_API_KEY: z.string().min(1).optional(),
    UPSTASH_REDIS_REST_URL: z.string().min(1).optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
    // Same values under the names the Vercel Marketplace Upstash integration injects.
    KV_REST_API_URL: z.string().min(1).optional(),
    KV_REST_API_TOKEN: z.string().min(1).optional(),
    CRON_SECRET: z.string().min(1).optional(),
    // Sentry (Task 23): server and edge errors only. Unset means monitoring is off.
    SENTRY_DSN: z.url().optional(),
    IP_HASH_SECRET: z.string().min(1).optional(),
    // Comma-separated list of recipients allowed to receive mail from previews.
    WAITLIST_EMAIL_ALLOWLIST: z.string().min(1).optional(),
    EMAIL_TRANSPORT: z.enum(["resend", "log"]).optional(),
    // Closed-beta app switch: the app routes stay dark until this is "true".
    BETA_APP_ENABLED: z.enum(["true", "false"]).default("false"),
    // Signs app cookies. Required on Vercel (preview and production) when the app is on.
    COOKIE_SECRET: z.string().min(1).optional(),
    CLERK_SECRET_KEY: z.string().min(1).optional(),
    // Public by design (it ships to the browser); listed here so the production check can see it.
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().min(1).optional(),
    // Default: "clerk" with a Clerk key or on Vercel, otherwise "stub" (local dev, tests).
    AUTH_MODE: z.enum(["clerk", "stub"]).optional(),
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    // "anthropic" calls the real API; "fake" is the scripted test double. Default:
    // "anthropic" on Vercel, "fake" elsewhere. Never "fake" on Vercel (refused below).
    // A missing key does not fail the build: the adapter throws at call time instead.
    AI_PROVIDER: z.enum(["anthropic", "fake"]).optional(),
    // Now places (D41): "osm" queries OpenStreetMap through Overpass, "fake" returns
    // invented fixture places. Weather: "metno" calls MET Norway, "fake" is fixed.
    // Default: the real provider on Vercel, "fake" elsewhere. Never "fake" on Vercel.
    PLACES_PROVIDER: z.enum(["osm", "fake"]).optional(),
    WEATHER_PROVIDER: z.enum(["metno", "fake"]).optional(),
    // The public Overpass instance is for moderate use; a dedicated one can replace it.
    OVERPASS_URL: z.url().default("https://overpass-api.de/api/interpreter"),
    // Check photo opt-in. Default false: the photo is never stored anywhere. When true,
    // ticked photos go to a private Vercel Blob store (EU region, set up by the founder).
    PHOTO_OPT_IN_ENABLED: z.enum(["true", "false"]).default("false"),
    // Set by Vercel when a Blob store is connected (OIDC auth); the token is the fallback.
    BLOB_STORE_ID: z.string().min(1).optional(),
    BLOB_READ_WRITE_TOKEN: z.string().min(1).optional(),
    // Stripe runs in TEST MODE only during the beta (D37): a live key is refused here.
    // A restricted key (rk_test_) works too. A missing key does not fail the build: the
    // adapter throws at call time instead.
    STRIPE_SECRET_KEY: z
      .string()
      .regex(
        /^(sk|rk)_test_/,
        "must be a Stripe test key (sk_test_ or rk_test_)",
      )
      .optional(),
    // Signing secret of the webhook endpoint (whsec_…), per environment.
    STRIPE_WEBHOOK_SECRET: z.string().min(1).optional(),
    // "stripe" calls the Stripe API; "fake" returns local Checkout URLs (tests, e2e).
    // Default: "stripe" on Vercel, "fake" elsewhere. Never "fake" on Vercel.
    STRIPE_PROVIDER: z.enum(["stripe", "fake"]).optional(),
    // Where the monthly budget alerts go (the founder). Empty = unset = support address.
    FOUNDER_ALERT_EMAIL: z.email().default(brand.supportEmail),
  })
  .superRefine((value, ctx) => {
    const onVercel = Boolean(value.VERCEL || value.VERCEL_ENV);
    if (value.AUTH_MODE === "stub" && onVercel) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_MODE"],
        message: "stub is not allowed on Vercel",
      });
    }
    for (const key of [
      "AI_PROVIDER",
      "PLACES_PROVIDER",
      "WEATHER_PROVIDER",
      "STRIPE_PROVIDER",
    ] as const) {
      if (value[key] === "fake" && onVercel) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "fake is not allowed on Vercel",
        });
      }
    }
    if (value.BETA_APP_ENABLED === "true" && onVercel && !value.COOKIE_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["COOKIE_SECRET"],
        message: "Required on Vercel when BETA_APP_ENABLED is true",
      });
    }
    // On Vercel the effective mode is clerk (stub is refused above), and clerkMiddleware
    // also wraps /api/*: without keys it would fail at runtime, so refuse at build time.
    if (value.BETA_APP_ENABLED === "true" && onVercel) {
      for (const key of [
        "CLERK_SECRET_KEY",
        "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
      ] as const) {
        if (!value[key]) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: "Required on Vercel when BETA_APP_ENABLED is true",
          });
        }
      }
    }
    if (
      value.PHOTO_OPT_IN_ENABLED === "true" &&
      !value.BLOB_STORE_ID &&
      !value.BLOB_READ_WRITE_TOKEN
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["PHOTO_OPT_IN_ENABLED"],
        message:
          "Needs a connected Blob store (BLOB_STORE_ID or BLOB_READ_WRITE_TOKEN)",
      });
    }
    if (value.EMAIL_TRANSPORT === "resend" && !value.RESEND_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "Required when EMAIL_TRANSPORT is resend",
      });
    }
  })
  .transform((value) => ({
    ...value,
    // Default: "resend" on Vercel production and previews when a key is configured
    // (previews deliver only to WAITLIST_EMAIL_ALLOWLIST, enforced by the mailer);
    // otherwise "log", so local runs and tests never send real email.
    EMAIL_TRANSPORT:
      value.EMAIL_TRANSPORT ??
      ((value.VERCEL_ENV === "production" || value.VERCEL_ENV === "preview") &&
      value.RESEND_API_KEY
        ? "resend"
        : "log"),
    AI_PROVIDER:
      value.AI_PROVIDER ??
      (value.VERCEL || value.VERCEL_ENV ? "anthropic" : "fake"),
    PLACES_PROVIDER:
      value.PLACES_PROVIDER ??
      (value.VERCEL || value.VERCEL_ENV ? "osm" : "fake"),
    STRIPE_PROVIDER:
      value.STRIPE_PROVIDER ??
      (value.VERCEL || value.VERCEL_ENV ? "stripe" : "fake"),
    WEATHER_PROVIDER:
      value.WEATHER_PROVIDER ??
      (value.VERCEL || value.VERCEL_ENV ? "metno" : "fake"),
    AUTH_MODE:
      value.AUTH_MODE ??
      (value.CLERK_SECRET_KEY || value.VERCEL || value.VERCEL_ENV
        ? "clerk"
        : "stub"),
  }));

const publicSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url(),
  NEXT_PUBLIC_POSTHOG_KEY: z.string().min(1).optional(),
  NEXT_PUBLIC_POSTHOG_HOST: z.url().default("https://eu.i.posthog.com"),
});

export type ServerEnv = z.output<typeof serverSchema>;
export type PublicEnv = z.output<typeof publicSchema>;

function parseWith<T extends z.ZodType>(
  schema: T,
  source: Source,
): z.output<T> {
  // Treat empty strings as unset so `VAR=` fails like a missing variable.
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== ""),
  );
  const result = schema.safeParse(cleaned);
  if (result.success) return result.data;

  const variables = [
    ...new Set(result.error.issues.map((issue) => String(issue.path[0]))),
  ];
  const details = result.error.issues.map(
    (issue) => `- ${String(issue.path[0])}: ${issue.message}`,
  );
  throw new EnvError(variables, details);
}

export function parseServerEnv(
  source: Source,
  options: {
    productionRequired?: readonly Requirement[];
    appProductionRequired?: readonly Requirement[];
  } = {},
): ServerEnv {
  const env = parseWith(serverSchema, source);
  if (env.VERCEL_ENV !== "production") return env;

  const required = [
    ...(options.productionRequired ?? PRODUCTION_REQUIRED),
    ...(env.BETA_APP_ENABLED === "true"
      ? (options.appProductionRequired ?? APP_PRODUCTION_REQUIRED)
      : []),
  ];
  const missing = required
    .map((entry) => (typeof entry === "string" ? [entry] : entry))
    .filter((names) => names.every((key) => env[key] === undefined))
    .map((names) => names.join("|"));
  if (missing.length > 0) {
    throw new EnvError(
      missing,
      missing.map(
        (name) =>
          `- ${name.replaceAll("|", " or ")}: Required when VERCEL_ENV is production`,
      ),
    );
  }
  return env;
}

export function parsePublicEnv(source: Source): PublicEnv {
  return parseWith(publicSchema, source);
}
