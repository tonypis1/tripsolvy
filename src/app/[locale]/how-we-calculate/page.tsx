import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { serverEnv } from "@/env/server";
import { routing } from "@/i18n/routing";
import { buildMetadata } from "@/lib/seo";
import { getSiteUrl } from "@/lib/site-url";
import { NOW_MINUTES_SAVED_PER_GO } from "@/server/now/schema";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "HowWeCalculate" });
  return buildMetadata({
    locale,
    path: "/how-we-calculate",
    title: t("metaTitle", { brand: brand.name }),
    description: t("metaDescription", { brand: brand.name }),
    siteUrl: getSiteUrl(),
    vercelEnv: serverEnv.VERCEL_ENV,
  });
}

/**
 * "How we calculate this" (PRODUCT_SPEC §4.5): the exact formulas behind the savings
 * counters, public and indexable. Static: the numbers come from the same constants the
 * server code uses (`NOW_MINUTES_SAVED_PER_GO`; the Check rule in
 * `src/server/check/savings.ts`).
 */
export default async function HowWeCalculatePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "HowWeCalculate" });
  const minutes = NOW_MINUTES_SAVED_PER_GO;
  const formula =
    "bg-surface rounded-2xl px-4 py-3 font-mono text-sm leading-relaxed break-words";

  return (
    <Container className="py-12 lg:py-16">
      <article className="flex max-w-2xl flex-col gap-8">
        <header className="flex flex-col gap-3">
          <h1 className="font-heading text-4xl font-extrabold tracking-tight text-balance">
            {t("title")}
          </h1>
          <p className="text-muted text-lg">{t("lead")}</p>
          <p className="font-semibold">{t("computedBy")}</p>
        </header>

        <section
          aria-labelledby="minutes-title"
          className="flex flex-col gap-3"
        >
          <h2
            id="minutes-title"
            className="font-heading text-2xl font-extrabold"
          >
            {t("minutesTitle")}
          </h2>
          <p>{t("minutesBody", { minutes })}</p>
          <p className={formula}>{t("minutesFormula", { minutes })}</p>
        </section>

        <section aria-labelledby="euros-title" className="flex flex-col gap-3">
          <h2 id="euros-title" className="font-heading text-2xl font-extrabold">
            {t("eurosTitle")}
          </h2>
          <p>{t("eurosBody")}</p>
          <p className={formula}>{t("eurosFormula")}</p>
          <p className="text-muted">{t("example")}</p>
        </section>

        <section aria-labelledby="ranges-title" className="flex flex-col gap-3">
          <h2
            id="ranges-title"
            className="font-heading text-2xl font-extrabold"
          >
            {t("rangesTitle")}
          </h2>
          <p>{t("rangesBody")}</p>
        </section>

        <footer className="border-surface-2 flex flex-col gap-2 border-t pt-6">
          <p className="font-semibold">{t("estimate")}</p>
          <p className="text-muted">{t("notMoney")}</p>
        </footer>
      </article>
    </Container>
  );
}
