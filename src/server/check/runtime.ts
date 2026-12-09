import "server-only";
import { after } from "next/server";
import { serverEnv } from "@/env/server";
import { getAiProvider } from "@/server/ai/provider";
import { activeAuthMode } from "@/server/auth/mode";
import type { Actor } from "@/server/auth/types";
import { addSpend } from "@/server/budget/service";
import { createMailer } from "@/server/email/mailer";
import { hashIp, resolveHashSecret } from "@/server/ip-hash";
import { logError } from "@/server/log";
import type { PhotoStore } from "@/server/photos/store";
import { VercelBlobPhotoStore } from "@/server/photos/vercel-blob";
import { createRateLimiters } from "@/server/rate-limit";
import { getQuotaDeps } from "@/server/quota/runtime";
import { selectCheckProvider } from "./ai-scripts";
import type { CheckDeps } from "./service";

// Built once per server instance, like the waitlist limiter (see waitlist/runtime.ts).
let limiters: ReturnType<typeof createRateLimiters> | undefined;

/**
 * AI rate limits (design §9): 10 requests / 10 min per user (`aiUser`), 2 anonymous
 * requests / 24 h per IP (`aiAnonIp`, keyed by the HMAC of the IP). Both fail closed.
 */
export function allowAiRequest(
  actor: Actor,
  ip: string | null,
): Promise<boolean> {
  limiters ??= createRateLimiters(serverEnv);
  return actor.kind === "user"
    ? limiters("aiUser", `user:${actor.userId}`)
    : limiters(
        "aiAnonIp",
        hashIp(ip ?? "unknown", resolveHashSecret(serverEnv)),
      );
}

/** True when the opt-in checkbox may be offered and honoured. */
export function photoOptInEnabled(): boolean {
  return serverEnv.PHOTO_OPT_IN_ENABLED === "true";
}

function photoStore(): PhotoStore | null {
  if (!photoOptInEnabled()) return null;
  return new VercelBlobPhotoStore({
    storeId: serverEnv.BLOB_STORE_ID,
    token: serverEnv.BLOB_READ_WRITE_TOKEN,
  });
}

/** Production wiring of `runCheck` for one request. */
export async function getCheckDeps(opts: {
  scriptHeader: string | null;
  signal: AbortSignal;
}): Promise<CheckDeps> {
  const quota = await getQuotaDeps();
  const mailer = createMailer(serverEnv);
  return {
    quota,
    ai: selectCheckProvider({
      authMode: activeAuthMode(serverEnv),
      onVercel: Boolean(serverEnv.VERCEL || serverEnv.VERCEL_ENV),
      scriptHeader: opts.scriptHeader,
      fallback: getAiProvider,
    }),
    photos: photoStore(),
    addSpend: (eur) =>
      addSpend(eur, new Date(), {
        db: quota.db,
        // The founder alert goes out after the response, so a slow send never delays it.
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
      }),
    signal: opts.signal,
  };
}
