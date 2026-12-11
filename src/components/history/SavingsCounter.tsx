import { Clock, PiggyBank } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";
import { formatPrice } from "@/lib/format-price";
import type { SavingsTotals } from "@/server/history/savings";

/**
 * The savings counters on the app home (PRODUCT_SPEC §6): minutes saved with Now and
 * € potentially saved with Check, with the link to the public explainer.
 */
export async function SavingsCounter({
  locale,
  totals,
}: {
  locale: "en" | "it";
  totals: SavingsTotals;
}) {
  const t = await getTranslations({ locale, namespace: "App.home.savings" });
  return (
    <section
      aria-labelledby="savings-title"
      data-testid="savings"
      className="bg-surface flex flex-col gap-3 rounded-2xl p-5"
    >
      <h2 id="savings-title" className="font-heading text-lg font-extrabold">
        {t("title", { brand: brand.name })}
      </h2>
      <ul className="flex flex-wrap gap-x-6 gap-y-2">
        <li className="flex items-center gap-2">
          <Clock aria-hidden="true" className="text-accent-2 size-5" />
          <span data-testid="savings-minutes">
            {t("minutes", { minutes: totals.minutes })}
          </span>
        </li>
        <li className="flex items-center gap-2">
          <PiggyBank aria-hidden="true" className="text-accent size-5" />
          <span data-testid="savings-euros">
            {t("euros", {
              amount: formatPrice(Math.round(totals.euros * 100), locale),
            })}
          </span>
        </li>
      </ul>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link
          href={`/${locale}/how-we-calculate`}
          className="focus-visible:outline-accent underline underline-offset-4 focus-visible:outline-2"
        >
          {t("how")}
        </Link>
        <Link
          href={`/${locale}/app/history`}
          className="focus-visible:outline-accent underline underline-offset-4 focus-visible:outline-2"
        >
          {t("history")}
        </Link>
      </p>
    </section>
  );
}
