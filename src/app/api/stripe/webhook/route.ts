import { connection } from "next/server";
import { handleStripeEvent } from "@/server/billing/webhook";
import { getWebhookSecret } from "@/server/billing/runtime";
import { getDb } from "@/server/db/client";
import { sendReceiptEmail, syncPassReminders } from "@/server/email/notify";
import { afterEmail } from "@/server/email/runtime";
import { logError } from "@/server/log";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * POST /api/stripe/webhook: Stripe event deliveries. Authenticated by the signature
 * (no Clerk, no beta gate: /api/stripe is a machine API). The body is read as raw text
 * because the signature covers the exact bytes. 400 on a bad signature or a live-mode
 * event; 500 makes Stripe retry later.
 */
export async function POST(request: Request) {
  await connection();
  const secret = getWebhookSecret();
  if (!secret) {
    logError("billing", "webhook called without STRIPE_WEBHOOK_SECRET", null);
    return Response.json(
      { error: "not_configured" },
      { status: 503, headers: NO_STORE },
    );
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return Response.json(
      { handled: "bad_signature" },
      { status: 400, headers: NO_STORE },
    );
  }
  try {
    const rawBody = await request.text();
    const { status, handled } = await handleStripeEvent(rawBody, signature, {
      db: await getDb(),
      webhookSecret: secret,
      now: () => new Date(),
      notify: {
        receipt: (userId, product) =>
          afterEmail("receipt", (deps) =>
            sendReceiptEmail(userId, product, deps),
          ),
        passesChanged: (userId) =>
          afterEmail("pass reminder", (deps) =>
            syncPassReminders(userId, deps),
          ),
      },
    });
    return Response.json({ handled }, { status, headers: NO_STORE });
  } catch (error) {
    logError("billing", "webhook failed", error);
    return Response.json(
      { error: "server_error" },
      { status: 500, headers: NO_STORE },
    );
  }
}
