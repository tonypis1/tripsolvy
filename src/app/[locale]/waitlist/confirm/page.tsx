import type { Metadata } from "next";
import { CircleCheck } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/Button";
import { WaitlistForm } from "@/components/waitlist/WaitlistForm";
import {
  WaitlistPage,
  WaitlistPageBody,
  WaitlistPageLoading,
  WaitlistPageTitle,
} from "@/components/waitlist/WaitlistPage";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";
import { logError } from "@/server/log";
import { getWaitlistDeps } from "@/server/waitlist/runtime";
import { confirm } from "@/server/waitlist/service";
import type { ConfirmResult } from "@/server/waitlist/types";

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
        <ConfirmOutcome locale={locale} searchParams={searchParams} />
      </Suspense>
    </WaitlistPage>
  );
}

async function ConfirmOutcome({
  locale,
  searchParams,
}: {
  locale: string;
  searchParams: SearchParams;
}) {
  // Only a real request may confirm: never a prerender or a prefetch.
  await connection();
  const token = (await searchParams).token;
  let outcome: ConfirmResult | "error";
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

  const t = await getTranslations({ locale, namespace: "Waitlist.confirm" });

  if (outcome === "confirmed") {
    return (
      <>
        <CircleCheck
          aria-hidden="true"
          className="text-accent-2 mb-6 size-14"
          strokeWidth={2.25}
        />
        <WaitlistPageTitle>{t("confirmed.title")}</WaitlistPageTitle>
        <WaitlistPageBody>{t("confirmed.body")}</WaitlistPageBody>
        <ol className="mt-6 flex flex-col gap-3 text-lg">
          {(["next1", "next2", "next3"] as const).map((key, i) => (
            <li key={key}>
              <span className="text-accent font-heading font-extrabold">
                {i + 1}.
              </span>{" "}
              {t(`confirmed.${key}`)}
            </li>
          ))}
        </ol>
      </>
    );
  }

  return (
    <>
      <WaitlistPageTitle>{t(`${outcome}.title`)}</WaitlistPageTitle>
      <WaitlistPageBody>{t(`${outcome}.body`)}</WaitlistPageBody>
      {outcome === "expired" ? (
        <div className="mt-10">
          <WaitlistForm locale={locale} />
        </div>
      ) : (
        outcome !== "already_confirmed" && (
          <Button href={`/${locale}#waitlist`} className="mt-8">
            {t("home")}
          </Button>
        )
      )}
    </>
  );
}
