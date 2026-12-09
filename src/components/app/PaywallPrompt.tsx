import { useLocale, useTranslations } from "next-intl";
import type { Ref } from "react";
import { Button } from "@/components/ui/Button";
import type { CityCode } from "@/config/cities";
import { FAIR_USE, PRICES } from "@/config/pricing";
import { formatPrice } from "@/lib/format-price";

export type PaywallReason = "no_credit" | "pass_other_city";

type Product = "tripPass" | "checkPack" | "annual";

const PRODUCTS: Record<PaywallReason, readonly Product[]> = {
  no_credit: ["tripPass", "checkPack", "annual"],
  // The pass is bound to another city: a Check Pack or Annual works here.
  pass_other_city: ["checkPack", "annual"],
};

/**
 * What to do when Check has no credit for you: the products, each marked as a beta with
 * no real charge. Checkout is wired in Task 17, so the buy buttons are disabled until
 * then. Prices and limits come from `src/config/pricing.ts`.
 */
export function PaywallPrompt({
  reason,
  passCity,
  headingRef,
}: {
  reason: PaywallReason;
  passCity?: CityCode;
  /** Lets the parent move focus here when the paywall replaces the form. */
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  const locale = useLocale() === "it" ? "it" : "en";
  const t = useTranslations("Paywall");
  const cities = useTranslations("Check.cities");
  const copy =
    reason === "pass_other_city" && passCity
      ? {
          title: t("otherCity.title", { city: cities(passCity) }),
          lead: t("otherCity.lead", { city: cities(passCity) }),
        }
      : { title: t("noCredit.title"), lead: t("noCredit.lead") };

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
      <ul className="flex flex-col gap-4">
        {PRODUCTS[reason].map((product) => {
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
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  disabled
                  className="disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {t("buy")}
                  <span className="sr-only"> {item.name}</span>
                </Button>
                <span className="text-muted text-sm">{t("checkoutSoon")}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
