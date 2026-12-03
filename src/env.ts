import { z } from "zod";

const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  NEXT_PUBLIC_SITE_URL: z.url(),
  VERCEL_GIT_COMMIT_SHA: z.string().min(1).optional(),
});

export type Env = z.infer<typeof schema>;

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

export function parseEnv(source: Record<string, string | undefined>): Env {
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

export const env: Env = parseEnv(process.env);
