import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { RetryButton } from "@/components/app/RetryButton";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Offline" });
  return {
    title: t("metaTitle", { brand: brand.name }),
    robots: { index: false, follow: false },
  };
}

/**
 * The offline state (Task 19). Static and public: the service worker keeps a copy of
 * each locale and shows it when an app navigation fails for lack of a connection.
 */
export default async function OfflinePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Offline" });

  return (
    <Container className="flex flex-col gap-6 py-16">
      <h1 className="font-heading text-3xl font-extrabold">{t("title")}</h1>
      <p className="text-muted max-w-prose">
        {t("body", { brand: brand.name })}
      </p>
      <div className="flex flex-wrap gap-3">
        <RetryButton label={t("retry")} />
        <Button href={`/${locale}/app`} variant="secondary">
          {t("home")}
        </Button>
      </div>
    </Container>
  );
}
