import type { MetadataRoute } from "next";
import { buildSitemap } from "@/lib/seo";
import { getSiteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemap(getSiteUrl());
}
