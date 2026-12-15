import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { notFound } from "next/navigation";
import { CheckFlow } from "@/components/check/CheckFlow";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { serverEnv } from "@/env/server";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { getDb } from "@/server/db/client";
import { getAppAccess } from "@/server/invites/gate";
import { activeTripCity } from "@/server/trips/service";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Check" });
  return { title: t("metaTitle", { brand: brand.name }) };
}

// Check (PRODUCT_SPEC §6). Like the app home, the layout's gate decides what is shown
// and the page checks the same (cached) access before rendering anything personal.
export default async function CheckPage({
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
  const t = await getTranslations({ locale, namespace: "Check" });
  // Only what the client components of this page use (the shell sends the rest).
  const { Check, Paywall, Location } = await getMessages({ locale });

  const owner =
    access.actor.kind === "user"
      ? { userId: access.actor.userId }
      : { anonId: access.actor.anonId };
  // The city of the trip in progress; without one the visitor picks it (no silent default).
  const city = await activeTripCity(owner, new Date(), await getDb());

  return (
    <Container className="py-10">
      <div className="flex max-w-xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl font-extrabold tracking-tight">
            {t("title")}
          </h1>
          <p className="text-muted">{t("lead")}</p>
        </div>
        <NextIntlClientProvider messages={{ Check, Paywall, Location }}>
          <CheckFlow
            defaultCity={city}
            actorKind={access.actor.kind}
            photoOptInEnabled={serverEnv.PHOTO_OPT_IN_ENABLED === "true"}
          />
        </NextIntlClientProvider>
      </div>
    </Container>
  );
}
