import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { getActor } from "@/server/auth/actor";

// The app is never indexed, whatever the page below sets.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// Defence in depth: the proxy already redirects visitors without a session; this
// covers anything that reaches the app without passing the proxy check.
async function RequireSession({
  locale,
  children,
}: {
  locale: string;
  children: ReactNode;
}) {
  const actor = await getActor();
  if (!actor) redirect(`/${locale}/sign-in`);
  return children;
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
    <AuthProvider>
      <Suspense fallback={null}>
        <RequireSession locale={locale}>{children}</RequireSession>
      </Suspense>
    </AuthProvider>
  );
}
