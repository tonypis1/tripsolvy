import type { Metadata, MetadataRoute } from "next";
import { brand } from "@/config/brand";
import { routing, type Locale } from "@/i18n/routing";

/**
 * Locale-less paths of every public page. The sitemap is built from this one
 * list: add a path here when a new page ships. "" is the locale home page.
 */
export const SITEMAP_PATHS: readonly string[] = [
  "",
  "/pricing",
  "/faq",
  "/how-we-calculate",
  "/privacy",
  "/terms",
  "/cookies",
];

/**
 * App and auth routes: never in the sitemap, disallowed here and noindex on the pages.
 * Robots rules match by prefix, so `/xx/app` intentionally also covers any `/xx/app...`.
 */
const NON_INDEXED_PATHS = ["app", "sign-in", "sign-up", "invite"].flatMap(
  (segment) => routing.locales.map((locale) => `/${locale}/${segment}`),
);

const OG_LOCALE: Record<Locale, string> = { en: "en_US", it: "it_IT" };

const trimTrailingSlash = (url: string) => url.replace(/\/+$/, "");

const localizedUrl = (siteUrl: string, locale: Locale, path: string) =>
  `${trimTrailingSlash(siteUrl)}/${locale}${path}`;

function languageAlternates(siteUrl: string, path: string) {
  return {
    ...Object.fromEntries(
      routing.locales.map((locale) => [
        locale,
        localizedUrl(siteUrl, locale, path),
      ]),
    ),
    "x-default": localizedUrl(siteUrl, routing.defaultLocale, path),
  };
}

export function buildMetadata(args: {
  locale: Locale;
  path: string;
  title: string;
  description: string;
  siteUrl: string;
  vercelEnv?: string;
}): Metadata {
  const { locale, path, title, description, vercelEnv } = args;
  const siteUrl = trimTrailingSlash(args.siteUrl);
  const url = localizedUrl(siteUrl, locale, path);
  // Same size as src/app/[locale]/opengraph-image.tsx.
  const image = {
    url: `${siteUrl}/${locale}/opengraph-image`,
    width: 1200,
    height: 630,
    alt: title,
  };

  return {
    metadataBase: new URL(siteUrl),
    title,
    description,
    alternates: {
      canonical: url,
      languages: languageAlternates(siteUrl, path),
    },
    openGraph: {
      type: "website",
      siteName: brand.name,
      title,
      description,
      url,
      locale: OG_LOCALE[locale],
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
    // Read by the design skill's checker (the product is an app); emitted
    // only outside production so live pages carry no tooling markers.
    ...(vercelEnv === "production"
      ? {}
      : { other: { "page-type": "software", "site-kind": "software" } }),
  };
}

export function buildSitemap(siteUrl: string): MetadataRoute.Sitemap {
  return SITEMAP_PATHS.flatMap((path) =>
    routing.locales.map((locale) => ({
      url: localizedUrl(siteUrl, locale, path),
      alternates: { languages: languageAlternates(siteUrl, path) },
    })),
  );
}

/** Only the production deployment is indexable; previews and local are not. */
export function buildRobots(args: {
  vercelEnv: string | undefined;
  siteUrl: string;
}): MetadataRoute.Robots {
  if (args.vercelEnv !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: { userAgent: "*", allow: "/", disallow: NON_INDEXED_PATHS },
    sitemap: `${trimTrailingSlash(args.siteUrl)}/sitemap.xml`,
  };
}

export function organizationJsonLd(siteUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: brand.name,
    url: siteUrl,
    email: brand.supportEmail,
  };
}

export function websiteJsonLd(siteUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: brand.name,
    url: siteUrl,
    inLanguage: [...routing.locales],
  };
}

/** JSON for an inline <script>: `<` is escaped so the payload cannot end the tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
