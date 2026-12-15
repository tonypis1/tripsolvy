import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import { AnalyticsProvider } from "@/components/analytics/AnalyticsProvider";
import { ConsentBanner } from "@/components/consent/ConsentBanner";
import { PhotoCredits } from "@/components/landing/PhotoCredits";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { HomeOnly } from "@/components/layout/HomeOnly";
import { MAIN_ID } from "@/components/layout/SkipLink";
import { publicEnv } from "@/env/public";

// Only these namespaces are used by client components; the rest of the
// messages stay on the server so the page payload stays small.
const CLIENT_NAMESPACES = ["Theme", "Language", "Waitlist", "Consent"] as const;

// Skip link, header, <main>, footer. Shared by the locale layout and the root
// 404 (which renders outside the locale layout), so they cannot drift apart.
export async function SiteShell({
  locale,
  children,
}: {
  locale: string;
  children: ReactNode;
}) {
  const messages = await getMessages({ locale });
  const clientMessages = Object.fromEntries(
    CLIENT_NAMESPACES.map((ns) => [ns, messages[ns]]),
  );

  return (
    <NextIntlClientProvider messages={clientMessages}>
      <Header locale={locale} />
      <main
        id={MAIN_ID}
        tabIndex={-1}
        className="flex flex-1 flex-col outline-none"
      >
        {children}
      </main>
      <Footer
        locale={locale}
        photoCredits={
          // The credited (non-CC0) city photographs appear on the landing page
          // only. The wrapper sits inside HomeOnly so other pages render no
          // empty credits element.
          <HomeOnly>
            <div className="text-muted text-xs" data-photo-credits="">
              <PhotoCredits locale={locale} />
            </div>
          </HomeOnly>
        }
      />
      <ConsentBanner />
      <AnalyticsProvider
        postHogKey={publicEnv.NEXT_PUBLIC_POSTHOG_KEY}
        host={publicEnv.NEXT_PUBLIC_POSTHOG_HOST}
      />
    </NextIntlClientProvider>
  );
}
