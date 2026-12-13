import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { HomeButtons } from "@/components/app/HomeButtons";
import { SavingsCounter } from "@/components/history/SavingsCounter";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { getDb } from "@/server/db/client";
import { loadSavings } from "@/server/history/service";
import { getAppAccess } from "@/server/invites/gate";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "App" });
  return { title: t("metaTitle", { brand: brand.name }) };
}

// The app home (PRODUCT_SPEC §6): Now, Check and Vote ("soon"), then the savings
// counters. The layout's gate
// decides what is shown; the page checks the same (cached) access because Next
// renders it even when the layout shows the closed screen instead.
export default async function AppHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  assertAppEnabled();
  const access = await getAppAccess();
  if (access.kind !== "open") return null;
  const t = await getTranslations({ locale, namespace: "App.home" });
  const owner =
    access.actor.kind === "user"
      ? { userId: access.actor.userId }
      : { anonId: access.actor.anonId };
  const totals = await loadSavings(owner, { db: await getDb() });

  return (
    <Container className="py-10">
      <div className="flex max-w-xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl font-extrabold tracking-tight">
            {t("title")}
          </h1>
          <p className="text-muted">{t("lead")}</p>
        </div>
        <HomeButtons locale={locale} />
        <SavingsCounter locale={locale} totals={totals} />
      </div>
    </Container>
  );
}
