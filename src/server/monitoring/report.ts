// The link between logError and Sentry. Errors the app handles itself never reach
// Next's onRequestError, so logError hands them to the reporter that instrumentation.ts
// registers when SENTRY_DSN is set. Without one (local, CI, tests) nothing happens.

export type ErrorReport = {
  scope: string;
  /** Safe to send: see toSafeError. */
  error: Error;
  /** One Sentry issue per kind of failure, whatever the stack looks like. */
  fingerprint: string[];
};

type Reporter = (report: ErrorReport) => void;

// On globalThis, because instrumentation and the routes are separate bundles, each with
// its own copy of this module.
const REPORTER = Symbol.for("app.error-reporter");
const store = globalThis as unknown as { [REPORTER]?: Reporter | null };

export function setErrorReporter(reporter: Reporter | null): void {
  store[REPORTER] = reporter;
}

/**
 * A copy of the error that carries `message` instead of its own: the original message
 * and its cause can echo emails, tokens or what a traveller typed. Only the stack
 * frames are kept.
 */
function toSafeError(name: string, message: string, original: unknown): Error {
  const safe = new Error(message);
  safe.name = name;
  let frames = "";
  if (original instanceof Error && original.stack) {
    const { stack, message: own } = original;
    const start = own ? stack.indexOf(own) : -1;
    frames = (start < 0 ? stack : stack.slice(start + own.length))
      .split("\n")
      .filter((line) => /^\s+at /.test(line))
      .join("\n");
  }
  safe.stack = `${name}: ${message}${frames && `\n${frames}`}`;
  return safe;
}

/** Reports a handled error. `name` and `detail` come from describeError (log.ts). */
export function reportError(
  scope: string,
  what: string,
  {
    name,
    detail,
    original,
  }: { name: string; detail: string; original: unknown },
): void {
  const reporter = store[REPORTER];
  if (!reporter) return;
  try {
    reporter({
      scope,
      error: toSafeError(name, `[${scope}] ${what}: ${detail}`, original),
      fingerprint: [scope, what, detail],
    });
  } catch {
    // Reporting must never break the request that is already failing.
  }
}

type VercelContext = { get?: () => { waitUntil?: (task: unknown) => void } };

/**
 * Lets a report finish before Vercel freezes the function. The SDK does this only on
 * the edge runtime; our routes run on Node.js.
 */
export function keepAlive(task: PromiseLike<unknown>): void {
  const context = (globalThis as Record<symbol, unknown>)[
    Symbol.for("@vercel/request-context")
  ] as VercelContext | undefined;
  context?.get?.()?.waitUntil?.(task);
}
