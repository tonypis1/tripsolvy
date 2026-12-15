import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { ClerkMarker } from "@/components/auth/ClerkMarker";
import { routing } from "@/i18n/routing";

// Clerk loads only on app-facing routes (see src/server/auth/paths.ts). They share this one
// provider: with one per section, the hidden previous route keeps its own provider mounted
// and Clerk's step navigation hangs (tests/unit/clerk-provider.test.ts).
export default async function ClerkLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return (
    <AuthProvider locale={locale}>
      <ClerkMarker />
      {children}
    </AuthProvider>
  );
}
