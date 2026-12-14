import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { routing } from "@/i18n/routing";

// Clerk loads only on app-facing routes (see src/server/auth/paths.ts).
export default async function SignUpLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return <AuthProvider locale={locale}>{children}</AuthProvider>;
}
