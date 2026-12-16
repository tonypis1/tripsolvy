// Next.js instrumentation (Task 23): Sentry for server and edge errors, only when
// SENTRY_DSN is set. There is no client SDK and no build plugin: nothing runs in the
// browser, and the build needs no Sentry token.
import type { Instrumentation } from "next";

export async function register() {
  const { sentryOptions } = await import("@/server/monitoring/sentry");
  const options = sentryOptions(process.env);
  if (!options) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.init(options);

  // Errors the app handles itself (logError).
  const { keepAlive, setErrorReporter } =
    await import("@/server/monitoring/report");
  setErrorReporter(({ scope, error, fingerprint }) => {
    Sentry.captureException(error, { tags: { scope }, fingerprint });
    keepAlive(Sentry.flush(2000));
  });
}

// Errors nothing caught.
export const onRequestError: Instrumentation.onRequestError = async (
  ...args
) => {
  if (!process.env.SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  const { keepAlive } = await import("@/server/monitoring/report");
  Sentry.captureRequestError(...args);
  keepAlive(Sentry.flush(2000));
};
