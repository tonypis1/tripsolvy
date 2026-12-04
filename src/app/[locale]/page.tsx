import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { CheckSection } from "@/components/landing/CheckSection";
import { ComingSoon } from "@/components/landing/ComingSoon";
import { FaqTeaser } from "@/components/landing/FaqTeaser";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { NowSection } from "@/components/landing/NowSection";
import { PricingTeaser } from "@/components/landing/PricingTeaser";
import { VoteSection } from "@/components/landing/VoteSection";
import { WaitlistSection } from "@/components/landing/WaitlistSection";
import { routing } from "@/i18n/routing";

// Read by the design skill's checker (design-taste-frontend): this page is a
// software landing (the product is an app).
export const metadata: Metadata = {
  other: { "page-type": "software", "site-kind": "software" },
};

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
