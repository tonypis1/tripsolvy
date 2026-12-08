import { describe, expect, it } from "vitest";
import {
  SITEMAP_PATHS,
  buildMetadata,
  buildRobots,
  buildSitemap,
  organizationJsonLd,
  serializeJsonLd,
  websiteJsonLd,
} from "@/lib/seo";

const siteUrl = "https://tripsolvy.com";

describe("buildMetadata", () => {
  const meta = buildMetadata({
    locale: "it",
    path: "/pricing",
    title: "Prezzi",
    description: "Descrizione",
    siteUrl,
  });

  it("sets the canonical URL for the locale and path", () => {
    expect(meta.alternates?.canonical).toBe("https://tripsolvy.com/it/pricing");
  });

  it("lists en, it and x-default (en) alternates", () => {
    expect(meta.alternates?.languages).toEqual({
      en: "https://tripsolvy.com/en/pricing",
      it: "https://tripsolvy.com/it/pricing",
      "x-default": "https://tripsolvy.com/en/pricing",
    });
  });

  it("uses no trailing slash for the locale root", () => {
    const home = buildMetadata({
      locale: "en",
      path: "",
      title: "t",
      description: "d",
      siteUrl,
    });
    expect(home.alternates?.canonical).toBe("https://tripsolvy.com/en");
  });

  it("sets Open Graph and Twitter with the sized locale OG image", () => {
    const image = {
      url: "https://tripsolvy.com/it/opengraph-image",
      width: 1200,
      height: 630,
      alt: "Prezzi",
    };
    expect(meta.openGraph).toMatchObject({
      type: "website",
      url: "https://tripsolvy.com/it/pricing",
      locale: "it_IT",
      images: [image],
    });
    expect(meta.twitter).toMatchObject({
      card: "summary_large_image",
      images: [image],
    });
  });

  it("sets metadataBase", () => {
    expect(String(meta.metadataBase)).toBe("https://tripsolvy.com/");
  });

  it("emits the design-skill markers outside production only", () => {
    expect(meta.other).toMatchObject({
      "page-type": "software",
      "site-kind": "software",
    });
    const prod = buildMetadata({
      locale: "en",
      path: "",
      title: "t",
      description: "d",
      siteUrl,
      vercelEnv: "production",
    });
    expect(prod.other).toBeUndefined();
    const preview = buildMetadata({
      locale: "en",
      path: "",
      title: "t",
      description: "d",
      siteUrl,
      vercelEnv: "preview",
    });
    expect(preview.other).toMatchObject({ "page-type": "software" });
  });
});

describe("buildSitemap", () => {
  const entries = buildSitemap(siteUrl);
  const urls = entries.map((entry) => entry.url);

  it("lists every route for both locales", () => {
    expect(urls).toEqual(
      expect.arrayContaining([
        "https://tripsolvy.com/en",
        "https://tripsolvy.com/it",
        "https://tripsolvy.com/en/pricing",
        "https://tripsolvy.com/it/pricing",
        "https://tripsolvy.com/en/faq",
        "https://tripsolvy.com/it/faq",
        "https://tripsolvy.com/en/privacy",
        "https://tripsolvy.com/it/privacy",
        "https://tripsolvy.com/en/terms",
        "https://tripsolvy.com/it/terms",
        "https://tripsolvy.com/en/cookies",
        "https://tripsolvy.com/it/cookies",
      ]),
    );
  });

  it("is driven by SITEMAP_PATHS (one entry per path and locale)", () => {
    expect(entries).toHaveLength(SITEMAP_PATHS.length * 2);
  });

  it("carries hreflang alternates", () => {
    const pricing = entries.find(
      (entry) => entry.url === "https://tripsolvy.com/en/pricing",
    );
    expect(pricing?.alternates?.languages).toMatchObject({
      en: "https://tripsolvy.com/en/pricing",
      it: "https://tripsolvy.com/it/pricing",
    });
  });
});

describe("buildRobots", () => {
  it("disallows everything outside production", () => {
    for (const vercelEnv of [undefined, "preview", "development"]) {
      const robots = buildRobots({ vercelEnv, siteUrl });
      expect(robots.rules).toEqual({ userAgent: "*", disallow: "/" });
      expect(robots.sitemap).toBeUndefined();
    }
  });

  it("allows all but the app and auth routes, and points to the sitemap in production", () => {
    const robots = buildRobots({ vercelEnv: "production", siteUrl });
    expect(robots.rules).toEqual({
      userAgent: "*",
      allow: "/",
      disallow: [
        "/en/app",
        "/it/app",
        "/en/sign-in",
        "/it/sign-in",
        "/en/sign-up",
        "/it/sign-up",
        "/en/invite",
        "/it/invite",
      ],
    });
    expect(robots.sitemap).toBe("https://tripsolvy.com/sitemap.xml");
  });

  it("never lists app routes in the sitemap", () => {
    const urls = buildSitemap(siteUrl).map((entry) => entry.url);
    expect(
      urls.filter((url) => /\/(app|sign-in|sign-up|invite)/.test(url)),
    ).toEqual([]);
  });
});

describe("JSON-LD", () => {
  it("describes the Organization without an address", () => {
    const org = organizationJsonLd(siteUrl);
    expect(org).toMatchObject({
      "@context": "https://schema.org",
      "@type": "Organization",
      url: siteUrl,
      email: "infots@tripsolvy.com",
    });
    expect(org).not.toHaveProperty("address");
  });

  it("describes the WebSite", () => {
    expect(websiteJsonLd(siteUrl)).toMatchObject({
      "@type": "WebSite",
      url: siteUrl,
    });
  });

  it("escapes < so the payload cannot close the script tag", () => {
    const out = serializeJsonLd({ a: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("<");
    expect(JSON.parse(out)).toEqual({
      a: "</script><script>alert(1)</script>",
    });
  });
});
