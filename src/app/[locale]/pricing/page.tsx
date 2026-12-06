import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { Check, Users } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { TrackView } from "@/components/analytics/AnalyticsProvider";
import {
  CityPhoto,
  LandingSection,
  SectionLead,
  SectionTitle,
} from "@/components/landing/Section";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { FREE_TIER, PRICES } from "@/config/pricing";
import { routing } from "@/i18n/routing";
import { formatPrice } from "@/lib/format-price";
import { buildMetadata } from "@/lib/seo";
import { serverEnv } from "@/env/server";
import { getSiteUrl } from "@/lib/site-url";

const order = (i: number) => ({ "--i": i }) as CSSProperties;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Pricing" });
  return buildMetadata({
    locale,
    path: "/pricing",
    title: t("metaTitle", { brand: brand.name }),
    description: t("metaDescription"),
    siteUrl: getSiteUrl(),
    vercelEnv: serverEnv.VERCEL_ENV,
  });
}

export default async function PricingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "Pricing" });
  const hours = PRICES.tripPass.hours;
  const scans = PRICES.checkPack.scans;

  const plans = [
    {
      id: "trip-pass",
      name: t("tripPassName"),
      summary: t("tripPassSummary", { hours }),
      price: formatPrice(PRICES.tripPass.cents, locale),
      features: [
        t("tripPass1", { hours }),
        t("tripPass2"),
        t("tripPass3", { hours }),
      ],
    },
    {
      id: "check-pack",
      name: t("checkPackName"),
      summary: t("checkPackSummary"),
      price: formatPrice(PRICES.checkPack.cents, locale),
      features: [t("checkPack1", { scans }), t("checkPack2"), t("checkPack3")],
    },
    {
      id: "annual",
      name: t("annualName"),
      summary: t("annualSummary"),
      price: formatPrice(PRICES.annual.cents, locale),
      per: t("perYear"),
      features: [t("annual1"), t("annual2"), t("annual3")],
    },
  ];

  return (
    <>
      <TrackView event="pricing_viewed" />
      <section
        data-enter=""
        aria-labelledby="pricing-title"
        className="landing-hero bg-bg pb-12 lg:pb-16"
      >
        <Container>
          <div className="hero-text">
            <div className="grid gap-6 lg:grid-cols-12 lg:gap-x-6">
              <div className="lg:col-span-6">
                <p
                  data-enter-item=""
                  style={order(0)}
                  className="text-accent-2 text-sm font-semibold"
                >
                  {t("eyebrow")}
                </p>
                <h1
                  id="pricing-title"
                  data-enter-line=""
                  className="font-heading mt-4 text-[44px] leading-[1.02] font-extrabold tracking-tight text-balance lg:text-[64px]"
                >
                  {t("title")}
                </h1>
              </div>
              <div
                data-enter-item=""
                style={order(1)}
                className="lg:col-span-6 lg:col-start-7"
              >
                <p className="text-muted max-w-[44ch] text-base leading-relaxed lg:text-lg">
                  {t("lead")}
                </p>
                <div className="mt-6">
                  <Button href={`/${locale}#waitlist`}>{t("cta")}</Button>
                </div>
              </div>
            </div>

            <ul className="mt-12 grid gap-6 md:grid-cols-3 lg:mt-16">
              {plans.map((plan, i) => (
                <li
                  key={plan.id}
                  data-enter-item=""
                  style={order(2 + i)}
                  className="flex"
                >
                  <Card className="flex flex-1 flex-col lg:p-8">
                    {/* Plan names are h2 under the page h1, so the outline
                        stays sequential (h1 → h2 → h3). */}
                    <h2 className="font-heading text-2xl font-extrabold">
                      {plan.name}
                    </h2>
                    <p className="text-muted mt-1 text-sm">{plan.summary}</p>
                    <p className="mt-6 flex items-baseline gap-2">
                      <span className="font-heading text-[44px] leading-none font-extrabold tracking-tight">
                        {plan.price}
                      </span>
                      {plan.per ? (
                        <span className="text-muted text-sm">{plan.per}</span>
                      ) : null}
                    </p>
                    <ul className="border-surface-2 mt-6 flex flex-col gap-3 border-t pt-6">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex gap-3 text-sm">
                          <Check
                            aria-hidden="true"
                            className="text-accent-2 mt-0.5 size-4 shrink-0"
                          />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                </li>
              ))}
            </ul>

            <p
              data-enter-item=""
              style={order(5)}
              className="text-muted mt-6 text-sm"
            >
              {t("fairUse")}
            </p>
          </div>
        </Container>
      </section>

      <LandingSection id="free" ground="surface">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-6">
          <div className="flex flex-col lg:col-span-6">
            <SectionTitle id="free">{t("freeTitle")}</SectionTitle>
            <SectionLead>
              {t("freeLead", { now: FREE_TIER.now, check: FREE_TIER.check })}
            </SectionLead>
            <ul className="mt-8">
              {[t("free1"), t("free2")].map((line) => (
                <li key={line} className="border-surface-2 border-t py-4">
                  {line}
                </li>
              ))}
            </ul>
            <div className="border-surface-2 mt-10 border-t pt-8 lg:mt-auto">
              <h3 className="font-heading text-2xl font-extrabold">
                {t("betaTitle")}
              </h3>
              <p className="text-muted mt-3 max-w-[46ch]">{t("betaBody")}</p>
              <div className="mt-6">
                <Button href={`/${locale}#waitlist`}>{t("cta")}</Button>
              </div>
            </div>
          </div>

          <div className="relative min-h-[420px] overflow-hidden rounded-[24px] sm:min-h-[480px] lg:col-span-6 lg:col-start-7 lg:min-h-[600px]">
            <CityPhoto
              id="rome"
              alt={t("photoAlt")}
              sizes="(min-width: 1024px) 900px, 180vw"
            />
            <div
              aria-labelledby="group-pass-name"
              role="group"
              className="bg-bg rounded-round absolute right-4 bottom-4 left-4 p-6 sm:right-auto sm:bottom-6 sm:left-6 sm:max-w-sm"
            >
              <p className="border-accent-2 text-accent-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold">
                <Users aria-hidden="true" className="size-3.5" />
                {t("groupBadge")}
              </p>
              <h3
                id="group-pass-name"
                className="font-heading mt-4 text-2xl font-extrabold"
              >
                {t("groupName")}
              </h3>
              <p className="font-heading mt-2 text-[36px] leading-none font-extrabold tracking-tight">
                {formatPrice(PRICES.groupPass.cents, locale)}
              </p>
              <p className="text-muted mt-3 text-sm">
                {t("groupDetail", { people: PRICES.groupPass.people })}
              </p>
              <div className="mt-5">
                <Button href={`/${locale}#vote`} variant="secondary">
                  {t("groupLink")}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </LandingSection>
    </>
  );
}
