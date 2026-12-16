// Error monitoring (Task 23): server and edge errors only, never the browser. Nothing
// personal leaves: the hook below keeps the request's method and path, drops the
// user, cookies, headers, body, query string and extra data, and masks emails, query
// strings, invite codes, record ids and database parameters everywhere else. Without
// SENTRY_DSN nothing starts.
import type { ErrorEvent, NodeOptions } from "@sentry/nextjs";

const EMAIL = /[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+/g;
// A query string after a URL or path: "?a=b&c=d" up to whitespace or a quote.
const QUERY = /\?[^\s"'<>]*/g;
// An invite link opens the beta for whoever holds it. /invite/start carries no code.
const INVITE = /\/invite\/(?!start(?![^\s/?#"'<>]))[^\s/?#"'<>]+/g;
// Ids of users, requests and shared Checks.
const UUID = /\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/gi;
// Drizzle appends the values of a failed query to its message.
const DB_PARAMS = /\nparams:[\s\S]*/;

/** Personal data and secrets out of a free-text string. */
function mask(text: string): string {
  return text
    .replace(DB_PARAMS, "\nparams: [removed]")
    .replace(EMAIL, "[email]")
    .replace(QUERY, "")
    .replace(INVITE, "/invite/[code]")
    .replace(UUID, "[id]");
}

function maskDeep(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return mask(value);
  if (!value || typeof value !== "object" || depth > 8) return value;
  if (Array.isArray(value)) return value.map((v) => maskDeep(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value))
    out[key] = key === "frames" ? codeLocations(v) : maskDeep(v, depth + 1);
  return out;
}

/**
 * Stack frames name our own code, so they stay readable: package folders contain an "@"
 * that the email mask would hide. Local variables are the only user data in them.
 */
function codeLocations(frames: unknown): unknown {
  if (!Array.isArray(frames)) return undefined;
  return frames.map((frame: Record<string, unknown>) => {
    const out = { ...frame };
    delete out.vars;
    return out;
  });
}

/** The Sentry beforeSend hook: see the file comment. */
export function scrubEvent(event: ErrorEvent): ErrorEvent | null {
  const { request } = event;
  const rest: ErrorEvent = { ...event };
  delete rest.request;
  delete rest.user;
  delete rest.extra;
  const clean = maskDeep(rest) as ErrorEvent;
  if (request) {
    clean.request = {
      ...(request.method ? { method: request.method } : {}),
      ...(request.url ? { url: mask(request.url) } : {}),
    };
  }
  return clean;
}

type SentryEnv = Record<string, string | undefined>;

/** Sentry's init options, or null when no DSN is set (local, CI, tests). */
export function sentryOptions(env: SentryEnv): NodeOptions | null {
  if (!env.SENTRY_DSN) return null;
  return {
    dsn: env.SENTRY_DSN,
    environment: env.VERCEL_ENV ?? "development",
    // No personal data collected by the SDK itself (v11 replaced sendDefaultPii
    // with these switches); scrubEvent below is the second line of defence.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      genAI: { inputs: false, outputs: false },
      queues: false,
      stackFrameVariables: false,
    },
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
    // No breadcrumbs from console output: messages can echo personal data.
    integrations: (defaults) =>
      defaults.filter((integration) => integration.name !== "Console"),
  };
}
