import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StubSignIn } from "@/components/auth/StubSignIn";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { serverEnv } from "@/env/server";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";

// The optional catch-all has no static value but the bare path; without this the
// build cannot prerender the page (Clerk's multi-step flows render on demand).
export function generateStaticParams() {
  return [{ "sign-up": [] }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Auth.signUp" });
  return {
    title: t("metaTitle", { brand: brand.name }),
    robots: { index: false, follow: false },
  };
}

export default async function SignUpPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  assertAppEnabled();

  const t = await getTranslations({ locale, namespace: "Auth" });

  return (
    <Container className="flex flex-col gap-6 py-12">
      <h1 className="text-3xl font-semibold">{t("signUp.title")}</h1>
      <p className="text-muted max-w-prose">{t("signUp.lead")}</p>
      {serverEnv.AUTH_MODE === "clerk" ? (
        // Same Suspense and props pattern as the sign-in page.
        <Suspense>
          <SignUp
            path={`/${locale}/sign-up`}
            signInUrl={`/${locale}/sign-in`}
            fallbackRedirectUrl={`/${locale}/app`}
          />
        </Suspense>
      ) : (
        <StubSignIn
          locale={locale}
          labels={{
            notice: t("stub.notice"),
            label: t("stub.label"),
            hint: t("stub.hint"),
            invalid: t("stub.invalid"),
            submit: t("stub.submit"),
          }}
        />
      )}
    </Container>
  );
}
