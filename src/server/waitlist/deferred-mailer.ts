import { describeError } from "@/server/log";
import type { Mailer } from "./types";

/**
 * Wraps a mailer so `sendConfirmation` only schedules the send (with Next's
 * `after()` in the app) and returns at once. The sign-up response then takes the
 * same time whether or not an email goes out, so it does not reveal membership.
 * A failed send is logged as one scrubbed line (error name and code only: never
 * the address, URL or token) and swallowed; the visitor can sign up again after
 * the cooldown.
 */
export function deferMailer(
  inner: Mailer,
  schedule: (task: () => Promise<void>) => void,
  log: (message: string) => void = (message) => console.error(message),
): Mailer {
  return {
    async sendConfirmation(args) {
      schedule(async () => {
        try {
          await inner.sendConfirmation(args);
        } catch (error) {
          log(`[waitlist] confirmation email failed: ${describeError(error)}`);
        }
      });
    },
  };
}
