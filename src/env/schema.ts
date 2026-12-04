// Pure parsing, deliberately without the "server-only" marker so next.config.ts can
// validate the environment at build time. Import `serverEnv` / `publicEnv` elsewhere.
import { z } from "zod";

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

const PRODUCTION_REQUIRED = [
  "DATABASE_URL",
  "RESEND_API_KEY",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "CRON_SECRET",
  "IP_HASH_SECRET",
] as const;

const serverSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
    VERCEL_URL: z.string().min(1).optional(),
    VERCEL_PROJECT_PRODUCTION_URL: z.string().min(1).optional(),
    VERCEL_GIT_COMMIT_SHA: z.string().min(1).optional(),
    DATABASE_URL: z.string().min(1).optional(),
    RESEND_API_KEY: z.string().min(1).optional(),
    UPSTASH_REDIS_REST_URL: z.string().min(1).optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
    CRON_SECRET: z.string().min(1).optional(),
    IP_HASH_SECRET: z.string().min(1).optional(),
    // Comma-separated list of recipients allowed to receive mail from previews.
    WAITLIST_EMAIL_ALLOWLIST: z.string().min(1).optional(),
    EMAIL_TRANSPORT: z.enum(["resend", "log"]).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.VERCEL_ENV !== "production") return;
    for (const key of PRODUCTION_REQUIRED) {
      if (value[key] === undefined) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "Required when VERCEL_ENV is production",
        });
      }
    }
  })
  .transform((value) => ({
    ...value,
    EMAIL_TRANSPORT:
      value.EMAIL_TRANSPORT ??
      (value.VERCEL_ENV === "production" ? "resend" : "log"),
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

export function parseServerEnv(source: Source): ServerEnv {
  return parseWith(serverSchema, source);
}

export function parsePublicEnv(source: Source): PublicEnv {
  return parseWith(publicSchema, source);
}
