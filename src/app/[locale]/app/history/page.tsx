import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { notFound } from "next/navigation";
import { HistoryList } from "@/components/history/HistoryList";
import type { TripGroupView } from "@/components/history/TripGroup";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { getDb } from "@/server/db/client";
import { listHistory } from "@/server/history/service";
import { getAppAccess } from "@/server/invites/gate";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "History" });
  return { title: t("metaTitle", { brand: brand.name }) };
}

// History (PRODUCT_SPEC §6): the visitor's completed requests grouped by trip. Like the
// other app pages, it checks the gate before rendering anything personal.
export default async function HistoryPage({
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
  const t = await getTranslations({ locale, namespace: "History" });
  const { History, Check } = await getMessages({ locale });

  const owner =
    access.actor.kind === "user"
      ? { userId: access.actor.userId }
      : { anonId: access.actor.anonId };
  const groups: TripGroupView[] = (
    await listHistory(owner, { db: await getDb() })
  ).map((group) => ({
    key: group.tripId ?? group.items[0]!.id,
    city: group.city,
    items: group.items.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
    })),
  }));

  return (
    <Container className="py-10">
      <div className="flex max-w-xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl font-extrabold tracking-tight">
            {t("title")}
          </h1>
          <p className="text-muted">{t("lead")}</p>
        </div>
        <NextIntlClientProvider messages={{ History, Check }}>
          <HistoryList groups={groups} />
        </NextIntlClientProvider>
      </div>
    </Container>
  );
}
