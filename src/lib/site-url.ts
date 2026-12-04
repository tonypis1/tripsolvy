import "server-only";
import { publicEnv } from "@/env/public";
import { serverEnv } from "@/env/server";
import { resolveSiteUrl } from "@/env/site-url";

/** Absolute origin for canonical URLs, sitemap and JSON-LD (preview-aware). */
export function getSiteUrl(): string {
  return resolveSiteUrl({
    VERCEL_ENV: serverEnv.VERCEL_ENV,
    VERCEL_URL: serverEnv.VERCEL_URL,
    NEXT_PUBLIC_SITE_URL: publicEnv.NEXT_PUBLIC_SITE_URL,
  });
}
