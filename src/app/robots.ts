import type { MetadataRoute } from "next";
import { serverEnv } from "@/env/server";
import { buildRobots } from "@/lib/seo";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return buildRobots({
    vercelEnv: serverEnv.VERCEL_ENV,
    siteUrl: getSiteUrl(),
  });
}
