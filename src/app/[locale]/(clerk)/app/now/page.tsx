import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { notFound } from "next/navigation";
import { NowFlow } from "@/components/now/NowFlow";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { getDb } from "@/server/db/client";
import { getAppAccess } from "@/server/invites/gate";
import { activeTripNow } from "@/server/trips/now-defaults";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Now" });
  return { title: t("metaTitle", { brand: brand.name }) };
}

// Now (PRODUCT_SPEC §8). Like Check, the layout's gate decides what is shown and the
// page checks the same (cached) access before rendering anything personal.
export default async function NowPage({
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
  const t = await getTranslations({ locale, namespace: "Now" });
  // Only what the client components of this page use (the shell sends the rest).
  const { Now, Paywall, Check } = await getMessages({ locale });

  const owner =
    access.actor.kind === "user"
      ? { userId: access.actor.userId }
      : { anonId: access.actor.anonId };
  // The trip in progress: its city's centre is the area offered first, and a user's
  // remembered choices make the next request one tap (an anonymous visitor's are in
  // the browser).
  const trip = await activeTripNow(owner, new Date(), await getDb());

  return (
    <Container className="py-10">
      <div className="flex max-w-xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl font-extrabold tracking-tight">
            {t("title")}
          </h1>
          <p className="text-muted">{t("lead")}</p>
        </div>
        {/* Check: the city names and the feedback thumbs, shared with Check. */}
        <NextIntlClientProvider messages={{ Now, Paywall, Check }}>
          <NowFlow
            initial={
              access.actor.kind === "user" ? (trip?.nowDefaults ?? null) : null
            }
            tripCity={trip?.city ?? null}
            actorKind={access.actor.kind}
          />
        </NextIntlClientProvider>
      </div>
    </Container>
  );
}
