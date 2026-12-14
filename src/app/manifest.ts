import type { MetadataRoute } from "next";
import { getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";

// Notturno (D28): night blue background and bar.
const NIGHT_BLUE = "#0F1420";

/**
 * The web app manifest at /manifest.webmanifest (installable app, Task 19). It is not
 * localized: it opens the default locale's app, and the visitor switches language there.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const locale = routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "Pwa" });
  return {
    id: `/${locale}/app`,
    name: t("name", { brand: brand.name }),
    short_name: t("shortName", { brand: brand.name }),
    description: t("description"),
    lang: locale,
    start_url: `/${locale}/app`,
    scope: "/",
    display: "standalone",
    background_color: NIGHT_BLUE,
    theme_color: NIGHT_BLUE,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
