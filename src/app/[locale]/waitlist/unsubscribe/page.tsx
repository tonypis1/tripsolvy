import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/Button";
import { UnsubscribeForm } from "@/components/waitlist/UnsubscribeForm";
import {
  WaitlistPage,
  WaitlistPageBody,
  WaitlistPageLoading,
  WaitlistPageTitle,
} from "@/components/waitlist/WaitlistPage";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";
import { isWellFormedToken } from "@/server/waitlist/tokens";

type Params = Promise<{ locale: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const localeOf = (locale: string) =>
  hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const locale = localeOf((await params).locale);
  const t = await getTranslations({
    locale,
    namespace: "Waitlist.unsubscribe",
  });
  return {
    title: `${t("metaTitle")} — ${brand.name}`,
    robots: { index: false, follow: false },
  };
}

// GET never deletes anything: it shows a button whose form post does (see
// UnsubscribeForm). The token is read per request inside Suspense.
export default async function UnsubscribePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const locale = localeOf((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations({
    locale,
    namespace: "Waitlist.unsubscribe",
  });

  return (
    <WaitlistPage>
      <Suspense fallback={<WaitlistPageLoading label={t("checking")} />}>
        <UnsubscribeOutcome locale={locale} searchParams={searchParams} />
      </Suspense>
    </WaitlistPage>
  );
}

async function UnsubscribeOutcome({
  locale,
  searchParams,
}: {
  locale: string;
  searchParams: SearchParams;
}) {
  const raw = (await searchParams).token;
  const token = typeof raw === "string" ? raw : "";
  if (isWellFormedToken(token)) {
    return <UnsubscribeForm token={token} locale={locale} />;
  }

  const t = await getTranslations({
    locale,
    namespace: "Waitlist.unsubscribe",
  });
  return (
    <>
      <WaitlistPageTitle>{t("invalid.title")}</WaitlistPageTitle>
      <WaitlistPageBody>{t("invalid.body")}</WaitlistPageBody>
      <Button href={`/${locale}`} variant="secondary" className="mt-8">
        {t("home")}
      </Button>
    </>
  );
}
