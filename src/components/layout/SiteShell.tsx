import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { MAIN_ID, SkipLink } from "@/components/layout/SkipLink";

// Skip link, header, <main>, footer. Shared by the locale layout and the root
// 404 (which renders outside the locale layout), so they cannot drift apart.
export function SiteShell({
  locale,
  children,
}: {
  locale: string;
  children: ReactNode;
}) {
  return (
    <NextIntlClientProvider>
      <SkipLink locale={locale} />
      <Header locale={locale} />
      <main
        id={MAIN_ID}
        tabIndex={-1}
        className="flex flex-1 flex-col focus:outline-none"
      >
        {children}
      </main>
      <Footer locale={locale} />
    </NextIntlClientProvider>
  );
}
