import { Gift } from "lucide-react";
import { getTranslations } from "next-intl/server";
import {
  CityPhoto,
  LandingSection,
  SectionLead,
  SectionTitle,
} from "@/components/landing/Section";
import { Button } from "@/components/ui/Button";
import { PRICES } from "@/config/pricing";
import { formatPrice } from "@/lib/format-price";

export async function PricingTeaser({ locale }: { locale: "en" | "it" }) {
  const t = await getTranslations({ locale, namespace: "Landing" });

  const rows = [
    {
      name: t("pricing.tripPassName"),
      detail: t("pricing.tripPassDetail"),
      price: formatPrice(PRICES.tripPass.cents, locale),
    },
    {
      name: t("pricing.checkPackName"),
      detail: t("pricing.checkPackDetail"),
      price: formatPrice(PRICES.checkPack.cents, locale),
    },
    {
      name: t("pricing.annualName"),
      detail: t("pricing.annualDetail"),
      price: formatPrice(PRICES.annual.cents, locale),
      per: t("pricing.perYear"),
    },
  ];

  return (
    <LandingSection id="pricing">
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-8">
        <div className="lg:col-span-5">
          <SectionTitle id="pricing">{t("pricing.title")}</SectionTitle>
          <SectionLead>{t("pricing.lead")}</SectionLead>
          <ul className="mt-8">
            {rows.map((row) => (
              <li
                key={row.name}
                className="border-surface-2 flex items-baseline justify-between gap-4 border-b py-4"
              >
                <div>
                  <p className="font-heading text-xl font-bold">{row.name}</p>
                  <p className="text-muted text-sm">{row.detail}</p>
                </div>
                <p className="text-right whitespace-nowrap">
                  <span className="font-heading text-3xl font-extrabold">
                    {row.price}
                  </span>
                  {row.per ? (
                    <span className="text-muted ml-1 text-sm">{row.per}</span>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-6 flex items-center gap-3 text-sm">
            <Gift
              aria-hidden="true"
              className="text-accent-2 size-5 shrink-0"
            />
            {t("pricing.free")}
          </p>
          <div className="mt-8">
            <Button href={`/${locale}/pricing`} variant="secondary">
              {t("pricing.link")}
            </Button>
          </div>
        </div>
        <div className="relative h-[280px] overflow-hidden rounded-[24px] sm:h-[420px] lg:col-span-6 lg:col-start-7 lg:h-[600px]">
          <CityPhoto
            id="paris"
            alt={t("photos.paris")}
            sizes="(min-width: 1024px) 900px, (min-width: 420px) 100vw, 420px"
          />
        </div>
      </div>
    </LandingSection>
  );
}
