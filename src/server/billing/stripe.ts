import Stripe from "stripe";
import type { Locale } from "@/i18n/routing";
import type { ProductKey } from "./products";

/**
 * The Stripe API version the app is written against. Pinned (the SDK's own default
 * moves with SDK upgrades), so a dependency bump never changes payloads silently.
 */
export const STRIPE_API_VERSION = "2026-11-18.endive" as const;

export type CheckoutSessionInput = {
  mode: "payment" | "subscription";
  lookupKey: string;
  userId: string;
  purchaseId: string;
  product: ProductKey;
  locale: Locale;
  successUrl: string;
  cancelUrl: string;
  /** Text next to the required terms checkbox: the withdrawal waiver. */
  waiverText: string;
  /** Text under the pay button ("beta — no real charge"). */
  submitText: string;
  expiresAt: Date;
};

/** Everything the app asks of Stripe, behind an interface so tests never call it. */
export interface StripeGateway {
  createCheckoutSession(
    input: CheckoutSessionInput,
  ): Promise<{ id: string; url: string }>;
  createPortalSession(
    customerId: string,
    returnUrl: string,
  ): Promise<{ url: string }>;
}

/**
 * Verifies the signature of a webhook body (the raw string, never a re-serialised
 * object) and returns the event. Throws on a bad signature. Offline: no API call.
 */
export function verifyStripeEvent(
  rawBody: string,
  signature: string,
  secret: string,
): Stripe.Event {
  return Stripe.webhooks.constructEvent(rawBody, signature, secret);
}

/** The real gateway (test-mode keys only: the env schema refuses live keys). */
export class StripeApiGateway implements StripeGateway {
  private readonly client: Stripe;

  constructor(secretKey: string) {
    if (!/^(sk|rk)_test_/.test(secretKey)) {
      throw new Error("Only Stripe test keys are allowed during the beta");
    }
    this.client = new Stripe(secretKey, {
      apiVersion: STRIPE_API_VERSION,
      maxNetworkRetries: 1,
      timeout: 15_000,
    });
  }

  async createCheckoutSession(input: CheckoutSessionInput) {
    const prices = await this.client.prices.list({
      lookup_keys: [input.lookupKey],
      active: true,
      limit: 1,
    });
    const price = prices.data[0];
    if (!price) throw new Error(`No Stripe price for ${input.lookupKey}`);
    const metadata = {
      userId: input.userId,
      product: input.product,
      purchaseId: input.purchaseId,
    };
    const session = await this.client.checkout.sessions.create({
      mode: input.mode,
      line_items: [{ price: price.id, quantity: 1 }],
      client_reference_id: input.userId,
      metadata,
      locale: input.locale,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      expires_at: Math.floor(input.expiresAt.getTime() / 1000),
      // The buyer must tick the waiver of the 14-day withdrawal right for digital
      // content that starts at once (the Checkout terms checkbox, with our text). The
      // terms URL itself is set in the Stripe Dashboard (founder guide).
      consent_collection: { terms_of_service: "required" },
      // New Stripe accounts turn on Managed Payments (Stripe as merchant of record) by
      // default, and it refuses custom_text. We sell as the merchant ourselves.
      managed_payments: { enabled: false },
      custom_text: {
        terms_of_service_acceptance: { message: input.waiverText },
        submit: { message: input.submitText },
      },
      ...(input.mode === "payment"
        ? { payment_intent_data: { metadata } }
        : { subscription_data: { metadata } }),
    });
    if (!session.url) throw new Error("Checkout Session without a URL");
    return { id: session.id, url: session.url };
  }

  async createPortalSession(customerId: string, returnUrl: string) {
    const portal = await this.client.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
    return { url: portal.url };
  }
}

/**
 * Local and e2e stand-in: the "Checkout" URL is the success URL itself (with the
 * session id filled in, as Stripe does), so a test can post a signed fake event to the
 * webhook and land on the pass page. Records every call.
 */
export class FakeStripeGateway implements StripeGateway {
  readonly sessions: (CheckoutSessionInput & { id: string })[] = [];
  readonly portals: { customerId: string; returnUrl: string }[] = [];
  failNext = false;
  private counter = 0;

  createCheckoutSession(input: CheckoutSessionInput) {
    if (this.failNext) {
      this.failNext = false;
      return Promise.reject(new Error("fake Stripe failure"));
    }
    this.counter += 1;
    const id = `cs_test_fake_${input.purchaseId.replaceAll("-", "")}_${this.counter}`;
    this.sessions.push({ ...input, id });
    return Promise.resolve({
      id,
      url: input.successUrl.replace("{CHECKOUT_SESSION_ID}", id),
    });
  }

  createPortalSession(customerId: string, returnUrl: string) {
    this.portals.push({ customerId, returnUrl });
    return Promise.resolve({ url: returnUrl });
  }
}
