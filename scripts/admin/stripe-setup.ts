// Creates the three beta products and their prices in the Stripe TEST account, found
// again by lookup key, so running it twice creates nothing new. Refuses any key that is
// not a test key. Prints what it created and what already existed.
//
//   pnpm admin:stripe-setup
//
// Needs STRIPE_SECRET_KEY (sk_test_… or rk_test_… with write access to products and
// prices) in .env.local. The key is never printed.
import Stripe from "stripe";
import { logError } from "@/server/log";

async function main(argv: string[]): Promise<void> {
  if (argv.length > 0) {
    console.error("Usage: pnpm admin:stripe-setup   (takes no arguments)");
    process.exit(1);
  }
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  if (!/^(sk|rk)_test_/.test(key)) {
    console.error(
      "STRIPE_SECRET_KEY must be a Stripe TEST key (sk_test_ or rk_test_). Nothing was created.",
    );
    process.exit(1);
  }

  const { STRIPE_API_VERSION } = await import("@/server/billing/stripe");
  const { PRODUCT_CENTS, PRODUCT_KEYS, PRODUCT_NAMES, STRIPE_PRODUCTS } =
    await import("@/server/billing/products");
  const stripe = new Stripe(key, { apiVersion: STRIPE_API_VERSION });

  for (const product of PRODUCT_KEYS) {
    const { lookupKey, mode } = STRIPE_PRODUCTS[product];
    const existing = await stripe.prices.list({
      lookup_keys: [lookupKey],
      active: true,
      limit: 1,
    });
    const found = existing.data[0];
    if (found) {
      if (found.livemode) throw new Error(`${lookupKey} is a live price`);
      const amount = ((found.unit_amount ?? 0) / 100).toFixed(2);
      console.log(`exists   ${lookupKey}  ${amount} EUR  (${found.id})`);
      if (found.unit_amount !== PRODUCT_CENTS[product]) {
        console.warn(
          `         warning: the app expects ${(PRODUCT_CENTS[product] / 100).toFixed(2)} EUR for ${lookupKey}`,
        );
      }
      continue;
    }
    const created = await stripe.products.create({
      name: PRODUCT_NAMES[product],
      metadata: { app_product: product },
      default_price_data: {
        currency: "eur",
        unit_amount: PRODUCT_CENTS[product],
        // Prices in src/config/pricing.ts are VAT-inclusive.
        tax_behavior: "inclusive",
        ...(mode === "subscription" ? { recurring: { interval: "year" } } : {}),
      },
    });
    const priceId =
      typeof created.default_price === "string"
        ? created.default_price
        : created.default_price?.id;
    if (!priceId) throw new Error(`No default price for ${lookupKey}`);
    // The lookup key is set on the price after creation (default_price_data has none).
    await stripe.prices.update(priceId, { lookup_key: lookupKey });
    const amount = (PRODUCT_CENTS[product] / 100).toFixed(2);
    console.log(
      `created  ${lookupKey}  ${amount} EUR  (${created.id}, ${priceId})`,
    );
  }
}

main(process.argv.slice(2))
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    logError("admin:stripe-setup", "failed", error);
    process.exit(1);
  });
