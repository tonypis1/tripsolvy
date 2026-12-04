import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { FaqList } from "@/components/faq/FaqList";
import { CityPhoto } from "@/components/landing/Section";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { FREE_TIER, PRICES } from "@/config/pricing";
import { routing } from "@/i18n/routing";
import { formatPrice } from "@/lib/format-price";
import { buildMetadata } from "@/lib/seo";
import { serverEnv } from "@/env/server";
import { getSiteUrl } from "@/lib/site-url";

const ITEM_IDS = [
  "what",
  "cities",
  "places",
  "check",
  "privacy",
  "partners",
  "prices",
  "beta",
  "join",
  "delete",
] as const;

const order = (i: number) => ({ "--i": i }) as CSSProperties;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Faq" });
  return buildMetadata({
    locale,
    path: "/faq",
    title: t("metaTitle", { brand: brand.name }),
    description: t("metaDescription"),
    siteUrl: getSiteUrl(),
    vercelEnv: serverEnv.VERCEL_ENV,
  });
}

export default async function FaqPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "Faq" });
  const values = {
    brand: brand.name,
    email: brand.supportEmail,
    tripPass: formatPrice(PRICES.tripPass.cents, locale),
    checkPack: formatPrice(PRICES.checkPack.cents, locale),
    annual: formatPrice(PRICES.annual.cents, locale),
    hours: PRICES.tripPass.hours,
    scans: PRICES.checkPack.scans,
    now: FREE_TIER.now,
    check: FREE_TIER.check,
  };
  // TODO(Task 11): restore the "join" answer to "sign up on the home page,
  // then confirm your email" once the waitlist form exists; until then
  // Faq.items.join.a says the form opens soon.
  const items = ITEM_IDS.map((id) => ({
    id,
    question: t(`items.${id}.q`, values),
    answer: t(`items.${id}.a`, values),
  }));

  return (
    <section
      data-enter=""
      aria-labelledby="faq-title"
      className="landing-hero bg-bg pb-16 lg:h-auto lg:min-h-svh"
    >
      <Container>
        <div className="hero-text grid gap-10 lg:grid-cols-12 lg:gap-x-6">
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-24">
              <p
                data-enter-item=""
                style={order(0)}
                className="text-accent-2 text-sm font-semibold"
              >
                {t("eyebrow")}
              </p>
              <h1
                id="faq-title"
                data-enter-line=""
                className="font-heading mt-4 text-[44px] leading-[1.02] font-extrabold tracking-tight text-balance lg:text-[52px]"
              >
                {t("title")}
              </h1>
              <p
                data-enter-item=""
                style={order(1)}
                className="text-muted mt-6 max-w-[42ch] text-base leading-relaxed lg:text-lg"
              >
                {t("lead", {
                  count: ITEM_IDS.length,
                  from: formatPrice(PRICES.checkPack.cents, locale),
                })}
              </p>
              <div data-enter-item="" style={order(2)} className="mt-8">
                <Button href={`/${locale}#waitlist`}>{t("cta")}</Button>
              </div>
              <p
                data-enter-item=""
                style={order(3)}
                className="text-muted mt-8 flex items-start gap-3 text-sm"
              >
                <Mail
                  aria-hidden="true"
                  className="text-accent-2 mt-0.5 size-5 shrink-0"
                />
                <span>
                  {t.rich("contact", {
                    address: brand.supportEmail,
                    email: (chunks) => (
                      <a
                        href={`mailto:${brand.supportEmail}`}
                        className="text-text decoration-accent hover:text-accent underline underline-offset-4 transition-colors"
                      >
                        {chunks}
                      </a>
                    ),
                  })}
                </span>
              </p>
              <div
                data-enter-media=""
                className="relative mt-8 h-48 overflow-hidden rounded-[24px] lg:h-40"
              >
                <CityPhoto
                  id="rome"
                  alt={t("photoAlt")}
                  sizes="(min-width: 1024px) 600px, 100vw"
                />
              </div>
            </div>
          </div>
          <div
            data-enter-item=""
            style={order(2)}
            className="lg:col-span-7 lg:col-start-6"
          >
            <FaqList items={items} />
          </div>
        </div>
      </Container>
    </section>
  );
}
