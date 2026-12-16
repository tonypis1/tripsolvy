import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { notFound } from "next/navigation";
import { AccountSettings } from "@/components/account/AccountSettings";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { serverEnv } from "@/env/server";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { activeAuthMode } from "@/server/auth/mode";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { getAppAccess } from "@/server/invites/gate";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Account" });
  return { title: t("metaTitle", { brand: brand.name }) };
}

// The account page (Task 21): language, pass reminders, data download and deletion.
// The reminders opt-out link in the email lands here with ?reminders=off|error.
export default async function AccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ reminders?: string | string[] }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  assertAppEnabled();
  const access = await getAppAccess();
  if (access.kind !== "open") return null;
  const t = await getTranslations({ locale, namespace: "Account" });
  const { reminders } = await searchParams;
  const banner =
    reminders === "off" || reminders === "error" ? reminders : null;

  const header = (
    <div className="flex flex-col gap-2">
      <h1 className="font-heading text-3xl font-extrabold tracking-tight">
        {t("title")}
      </h1>
      <p className="text-muted">{t("lead")}</p>
    </div>
  );

  if (access.actor.kind !== "user") {
    return (
      <Container className="py-10">
        <div className="flex max-w-xl flex-col gap-6">
          {header}
          <p>{t("accountRequired")}</p>
          <div>
            <Button href={`/${locale}/sign-up`}>{t("createAccount")}</Button>
          </div>
        </div>
      </Container>
    );
  }

  const db = await getDb();
  const [row] = await db
    .select({ passReminders: users.passReminders })
    .from(users)
    .where(eq(users.id, access.actor.userId))
    .limit(1);
  const { Account, Language } = await getMessages({ locale });
  const footer = await getTranslations({ locale, namespace: "Footer" });
  const link =
    "focus-visible:outline-accent inline-flex min-h-11 items-center font-semibold underline underline-offset-4 focus-visible:outline-2";

  return (
    <Container className="py-10">
      <div className="flex max-w-xl flex-col gap-8">
        {header}
        {banner ? (
          <p
            role="status"
            className="bg-surface-2 rounded-2xl p-4 font-semibold"
          >
            {t(`banner.${banner}`)}
          </p>
        ) : null}
        <NextIntlClientProvider messages={{ Account, Language }}>
          <AccountSettings
            locale={locale}
            passReminders={row?.passReminders ?? true}
            clerk={activeAuthMode(serverEnv) === "clerk"}
          />
        </NextIntlClientProvider>
        <div className="flex flex-col items-start gap-2">
          {/* Same control as the site footer: ConsentBanner listens for it. */}
          <button
            type="button"
            data-consent-open=""
            className={`${link} cursor-pointer`}
          >
            {footer("cookieSettings")}
          </button>
          <Link href={`/${locale}/privacy`} className={link}>
            {t("privacy")}
          </Link>
        </div>
      </div>
    </Container>
  );
}
