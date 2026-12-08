import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { BetaClosed } from "@/components/app/BetaClosed";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Invite.closed" });
  return {
    title: t("metaTitle", { brand: brand.name }),
    robots: { index: false, follow: false },
  };
}

// Where an invite link that does not open lands (status 200, same screen whatever
// the reason: unknown, revoked, redeemed or rate limited).
export default async function InviteClosedPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  assertAppEnabled();
  return <BetaClosed locale={locale} />;
}
