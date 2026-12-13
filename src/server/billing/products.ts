import { PRICES } from "@/config/pricing";
import type { PurchaseProduct } from "@/server/db/schema";

/**
 * The three beta products and their Stripe prices, found by lookup key (created by
 * `pnpm admin:stripe-setup`). Amounts come from `src/config/pricing.ts`.
 */
export const STRIPE_PRODUCTS = {
  trip_pass: { lookupKey: "trip_pass_499", mode: "payment" },
  check_pack: { lookupKey: "check_pack_299", mode: "payment" },
  annual: { lookupKey: "annual_3900", mode: "subscription" },
} as const satisfies Record<
  PurchaseProduct,
  { lookupKey: string; mode: "payment" | "subscription" }
>;

export type ProductKey = keyof typeof STRIPE_PRODUCTS;

export const PRODUCT_KEYS = Object.keys(STRIPE_PRODUCTS) as ProductKey[];

/** VAT-inclusive price in cents. */
export const PRODUCT_CENTS: Record<ProductKey, number> = {
  trip_pass: PRICES.tripPass.cents,
  check_pack: PRICES.checkPack.cents,
  annual: PRICES.annual.cents,
};

/** Names used for the Stripe products (setup script) and logs; never shown in the UI. */
export const PRODUCT_NAMES: Record<ProductKey, string> = {
  trip_pass: "Trip Pass (72 h)",
  check_pack: "Check Pack (5 scans)",
  annual: "Annual",
};
