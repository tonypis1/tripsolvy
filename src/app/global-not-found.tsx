import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";
import { SiteShell } from "@/components/layout/SiteShell";
import { RootDocument } from "@/components/RootDocument";
import "./globals.css";

// Unmatched URLs (including unknown paths inside a locale) render this root
// 404 on the server, so the status code and the localized text are in the
// first HTML response. `notFound()` thrown from a page cannot do that: Next
// answers it with an empty error shell and renders the text on the client.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "NotFound" });
  return {
    title: `${t("title")} — ${brand.name}`,
    description: t("description"),
    robots: { index: false },
  };
}

export default async function NotFound() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "NotFound" });

  return (
    <RootDocument locale={locale}>
      <SiteShell locale={locale}>
        <div className="flex flex-1 items-center justify-center p-8">
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
        </div>
      </SiteShell>
    </RootDocument>
  );
}
