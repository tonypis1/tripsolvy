import { SeverityNumber } from "@opentelemetry/api-logs";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  ConfirmOutcomeView,
  type ConfirmOutcome,
} from "@/components/waitlist/ConfirmOutcomeView";
import {
  WaitlistPage,
  WaitlistPageLoading,
} from "@/components/waitlist/WaitlistPage";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";
import { logError } from "@/server/log";
import { emitPostHogLog } from "@/server/posthog-log";
import { getWaitlistDeps } from "@/server/waitlist/runtime";
import { confirm } from "@/server/waitlist/service";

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
  const t = await getTranslations({ locale, namespace: "Waitlist.confirm" });
  return {
    title: `${t("metaTitle")} — ${brand.name}`,
    robots: { index: false, follow: false },
  };
}

// The static shell (frame + "checking" fallback) is prerendered; the outcome is
// computed per request inside Suspense, because it reads the token from the URL.
export default async function ConfirmPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const locale = localeOf((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Waitlist.confirm" });

  return (
    <WaitlistPage>
      <Suspense fallback={<WaitlistPageLoading label={t("checking")} />}>
        <ConfirmResultSection locale={locale} searchParams={searchParams} />
      </Suspense>
    </WaitlistPage>
  );
}

async function ConfirmResultSection({
  locale,
  searchParams,
}: {
  locale: string;
  searchParams: SearchParams;
}) {
  // Only a real request may confirm: never a prerender or a prefetch.
  await connection();
  const token = (await searchParams).token;
  let outcome: ConfirmOutcome;
  try {
    outcome = await confirm(
      typeof token === "string" ? token : "",
      await getWaitlistDeps(),
    );
  } catch (error) {
    // Never a 500: a friendly page, and only the error name/code in the logs.
    logError("waitlist", "confirm failed", error);
    outcome = "error";
  }

  await emitPostHogLog("waitlist_confirmation_processed", SeverityNumber.INFO, {
    outcome,
  });

  const t = await getTranslations({ locale, namespace: "Waitlist.confirm" });
  return (
    <ConfirmOutcomeView
      outcome={outcome}
      locale={locale}
      t={(key) => t(key as Parameters<typeof t>[0])}
    />
  );
}
