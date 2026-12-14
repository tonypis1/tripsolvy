import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { TrackView } from "@/components/analytics/AnalyticsProvider";
import { AppHeader } from "@/components/app/AppHeader";
import { BetaClosed } from "@/components/app/BetaClosed";
import { RegisterSw } from "@/components/app/RegisterSw";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { getAppAccess } from "@/server/invites/gate";

// The app is never indexed, whatever the page below sets. Only the app links the web
// app manifest (Task 19), so the marketing pages do not fetch it.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
};

// The gate (rules in getAppAccess): open → app bar + page; closed → "beta is closed";
// signed out → sign-in (the proxy already redirects; this covers anything that
// skips it).
async function AppGate({
  locale,
  children,
}: {
  locale: string;
  children: ReactNode;
}) {
  const access = await getAppAccess();
  if (access.kind === "signed-out") redirect(`/${locale}/sign-in`);
  if (access.kind === "closed") return <BetaClosed locale={locale} />;
  return (
    <>
      <AppHeader locale={locale} anonymous={access.actor.kind === "anon"} />
      <RegisterSw />
      {access.justRedeemed ? <TrackView event="signup_completed" /> : null}
      {children}
    </>
  );
}

export default async function AppLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  assertAppEnabled();

  return (
    <AuthProvider locale={locale}>
      <Suspense fallback={null}>
        <AppGate locale={locale}>{children}</AppGate>
      </Suspense>
    </AuthProvider>
  );
}
