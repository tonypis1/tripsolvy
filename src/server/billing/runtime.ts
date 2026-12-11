import "server-only";
import { serverEnv } from "@/env/server";
import {
  FakeStripeGateway,
  StripeApiGateway,
  type StripeGateway,
} from "./stripe";

// Built once per server instance. The fake keeps its records for the life of the
// process (local runs and e2e only: the env schema refuses "fake" on Vercel).
let gateway: StripeGateway | undefined;

/** The Stripe adapter selected by STRIPE_PROVIDER (stripe on Vercel, fake elsewhere). */
export function getStripeGateway(): StripeGateway {
  if (gateway) return gateway;
  if (serverEnv.STRIPE_PROVIDER === "stripe") {
    const key = serverEnv.STRIPE_SECRET_KEY;
    if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
    gateway = new StripeApiGateway(key);
  } else {
    gateway = new FakeStripeGateway();
  }
  return gateway;
}

/** The webhook signing secret of this environment, or null when it is not set. */
export function getWebhookSecret(): string | null {
  return serverEnv.STRIPE_WEBHOOK_SECRET ?? null;
}
