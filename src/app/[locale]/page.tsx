import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { TrackView } from "@/components/analytics/AnalyticsProvider";
import { CheckSection } from "@/components/landing/CheckSection";
import { ComingSoon } from "@/components/landing/ComingSoon";
import { FaqTeaser } from "@/components/landing/FaqTeaser";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { NowSection } from "@/components/landing/NowSection";
import { PricingTeaser } from "@/components/landing/PricingTeaser";
import { VoteSection } from "@/components/landing/VoteSection";
import { WaitlistSection } from "@/components/landing/WaitlistSection";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";
import { buildMetadata } from "@/lib/seo";
import { serverEnv } from "@/env/server";
import { getSiteUrl } from "@/lib/site-url";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return buildMetadata({
    locale,
    path: "",
    title: t("title", { brand: brand.name }),
    description: t("description"),
    siteUrl: getSiteUrl(),
    vercelEnv: serverEnv.VERCEL_ENV,
  });
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);

  return (
    <>
      <TrackView event="landing_viewed" />
      <Hero locale={locale} />
      <HowItWorks locale={locale} />
      <NowSection locale={locale} />
      <CheckSection locale={locale} />
      <VoteSection locale={locale} />
      <ComingSoon locale={locale} />
      <PricingTeaser locale={locale} />
      <FaqTeaser locale={locale} />
      <WaitlistSection locale={locale} />
    </>
  );
}
