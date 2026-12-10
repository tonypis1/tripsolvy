import "server-only";
import { after } from "next/server";
import { serverEnv } from "@/env/server";
import type { Db } from "@/server/db/types";
import { createMailer } from "@/server/email/mailer";
import { logError } from "@/server/log";
import { addSpend } from "./service";

/**
 * Production wiring of `addSpend` for the AI services (Check, Now): real spend goes to
 * the monthly budget, and a founder alert goes out after the response, so a slow send
 * never delays it.
 */
export function spendRecorder(db: Db): (eur: number) => Promise<unknown> {
  const mailer = createMailer(serverEnv);
  return (eur) =>
    addSpend(eur, new Date(), {
      db,
      mailer: {
        sendBudgetAlert: async (args) => {
          after(async () => {
            try {
              await mailer.sendBudgetAlert(args);
            } catch (error) {
              logError("budget", "founder alert failed", error);
            }
          });
        },
      },
      alertTo: serverEnv.FOUNDER_ALERT_EMAIL,
    });
}
