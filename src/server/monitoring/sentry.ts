// Error monitoring (Task 23): server and edge errors only, never the browser. Nothing
// personal leaves: the hook below keeps the request's method and path, drops the
// user, cookies, headers, body, query string and extra data, and masks emails and
// query strings in messages and breadcrumbs. Without SENTRY_DSN nothing starts.
import type { ErrorEvent, NodeOptions } from "@sentry/nextjs";

const EMAIL = /[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+/g;
// A query string after a URL or path: "?a=b&c=d" up to whitespace or a quote.
const QUERY = /\?[^\s"'<>]*/g;

/** Emails and query strings out of a free-text string. */
function mask(text: string): string {
  return text.replace(EMAIL, "[email]").replace(QUERY, "");
}

function maskDeep(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return mask(value);
  if (!value || typeof value !== "object" || depth > 8) return value;
  if (Array.isArray(value)) return value.map((v) => maskDeep(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value))
    out[key] = maskDeep(v, depth + 1);
  return out;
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
