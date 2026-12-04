import { describe, expect, it } from "vitest";
import { resolveSiteUrl } from "@/env/site-url";

describe("resolveSiteUrl", () => {
  it("uses the deployment URL on previews", () => {
    expect(
      resolveSiteUrl({
        VERCEL_ENV: "preview",
        VERCEL_URL: "x-y.vercel.app",
        NEXT_PUBLIC_SITE_URL: "https://tripsolvy.com",
      }),
    ).toBe("https://x-y.vercel.app");
  });

  it("uses the canonical URL in production", () => {
    expect(
      resolveSiteUrl({
        VERCEL_ENV: "production",
        VERCEL_URL: "x-y.vercel.app",
        NEXT_PUBLIC_SITE_URL: "https://tripsolvy.com",
      }),
    ).toBe("https://tripsolvy.com");
  });

  it("uses the canonical URL outside Vercel", () => {
    expect(
      resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }),
    ).toBe("http://localhost:3000");
  });

  it("falls back to the canonical URL on a preview without VERCEL_URL", () => {
    expect(
      resolveSiteUrl({
        VERCEL_ENV: "preview",
        NEXT_PUBLIC_SITE_URL: "https://tripsolvy.com",
      }),
    ).toBe("https://tripsolvy.com");
  });
});
