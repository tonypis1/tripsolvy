import { SignIn } from "@clerk/nextjs";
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
  return [{ "sign-in": [] }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Auth.signIn" });
  return {
    title: t("metaTitle", { brand: brand.name }),
    robots: { index: false, follow: false },
  };
}

export default async function SignInPage({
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
      <h1 className="text-3xl font-semibold">{t("signIn.title")}</h1>
      <p className="text-muted max-w-prose">{t("signIn.lead")}</p>
      {serverEnv.AUTH_MODE === "clerk" ? (
        // <SignIn /> inside Suspense keeps `next build` working with Cache Components:
        // https://clerk.com/docs/nextjs/guides/development/custom-sign-in-or-up-page
        // path / signUpUrl / fallbackRedirectUrl:
        // https://clerk.com/docs/nextjs/reference/components/authentication/sign-in
        <Suspense>
          <SignIn
            path={`/${locale}/sign-in`}
            signUpUrl={`/${locale}/sign-up`}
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
