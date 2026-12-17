import { useLocale, useTranslations } from "next-intl";
import { useId, type Ref } from "react";
import { BuyButton, type BuyProduct } from "@/components/billing/BuyButton";
import type { CityCode } from "@/config/cities";
import { FAIR_USE, PRICES } from "@/config/pricing";
import { formatPrice } from "@/lib/format-price";

export type PaywallReason = "no_credit" | "pass_other_city";

export type Product = "tripPass" | "checkPack" | "annual";

const CHECKOUT_PRODUCT: Record<Product, BuyProduct> = {
  tripPass: "trip_pass",
  checkPack: "check_pack",
  annual: "annual",
};

export type PaywallService = "check" | "now";

const PRODUCTS: Record<
  PaywallService,
  Record<PaywallReason, readonly Product[]>
> = {
  check: {
    no_credit: ["tripPass", "checkPack", "annual"],
    // The pass is bound to another city: a Check Pack or Annual works here.
    pass_other_city: ["checkPack", "annual"],
  },
  // The Check Pack covers Check only. With a pass for another city, a pass for this
  // city or the Annual plan works here.
  now: {
    no_credit: ["tripPass", "annual"],
    pass_other_city: ["tripPass", "annual"],
  },
};

/**
 * What to do when Check or Now has no credit for you: the products that cover the
 * service, each marked as a beta with no real charge, each with a buy button that opens
 * a Stripe Checkout in test mode. Prices and limits come from `src/config/pricing.ts`.
 */
export function PaywallPrompt({
  reason,
  passCity,
  service = "check",
  headingRef,
}: {
  reason: PaywallReason;
  passCity?: CityCode;
  service?: PaywallService;
  /** Lets the parent move focus here when the paywall replaces the form. */
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  const t = useTranslations("Paywall");
  const cities = useTranslations("Check.cities");
  const prefix = service === "now" ? "now." : "";
  const copy =
    reason === "pass_other_city" && passCity
      ? {
          title: t(`${prefix}otherCity.title`, { city: cities(passCity) }),
          lead: t(`${prefix}otherCity.lead`, { city: cities(passCity) }),
        }
      : {
          title: t(`${prefix}noCredit.title`),
          lead: t(`${prefix}noCredit.lead`),
        };

  return (
    <section aria-labelledby="paywall-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2
          id="paywall-title"
          ref={headingRef}
          tabIndex={-1}
          className="font-heading text-2xl font-extrabold focus-visible:outline-none"
        >
          {copy.title}
        </h2>
        <p className="text-muted">{copy.lead}</p>
      </div>
      <ProductCards products={PRODUCTS[service][reason]} />
    </section>
  );
}

/**
 * The product cards with their price, limits, the beta notice and a buy button, after
 * the test card to use in the Checkout (also read with each buy button).
 */
export function ProductCards({ products }: { products: readonly Product[] }) {
  const locale = useLocale() === "it" ? "it" : "en";
  const t = useTranslations("Paywall");
  const testCardId = useId();
  const details: Record<
    Product,
    { name: string; price: string; detail: string }
  > = {
    tripPass: {
      name: t("tripPass.name"),
      price: formatPrice(PRICES.tripPass.cents, locale),
      detail: t("tripPass.detail", {
        hours: PRICES.tripPass.hours,
        requests: FAIR_USE.tripPassRequests,
      }),
    },
    checkPack: {
      name: t("checkPack.name"),
      price: formatPrice(PRICES.checkPack.cents, locale),
      detail: t("checkPack.detail", { scans: PRICES.checkPack.scans }),
    },
    annual: {
      name: t("annual.name"),
      price: t("annual.price", {
        price: formatPrice(PRICES.annual.cents, locale),
      }),
      detail: t("annual.detail", {
        requests: FAIR_USE.annualRequestsPerMonth,
      }),
    },
  };

  return (
    <div className="flex flex-col gap-4">
      <p
        id={testCardId}
        data-testid="test-card"
        className="bg-surface-2 rounded-2xl p-4 font-semibold"
      >
        {t.rich("testCard", {
          number: (chunks) => (
            <span className="whitespace-nowrap">{chunks}</span>
          ),
        })}
      </p>
      <ul className="flex flex-col gap-4">
        {products.map((product) => {
          const item = details[product];
          return (
            <li
              key={product}
              className="bg-surface flex flex-col gap-3 rounded-2xl p-5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="font-heading text-lg font-extrabold">
                  {item.name}
                </h3>
                <p className="font-heading text-lg font-extrabold">
                  {item.price}
                </p>
              </div>
              <p>{item.detail}</p>
              <p className="text-muted text-sm font-semibold">
                {t("betaNoCharge")}
              </p>
              <BuyButton
                product={CHECKOUT_PRODUCT[product]}
                name={item.name}
                describedBy={testCardId}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
