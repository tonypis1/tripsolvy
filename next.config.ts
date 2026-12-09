import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
// Validate environment variables when the config loads (build and dev start).
import { parsePublicEnv, parseServerEnv } from "./src/env/schema";

parseServerEnv(process.env);
parsePublicEnv(process.env);

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Local-only data (.tmp/emails.jsonl, .tmp/pglite) is reachable through
  // process.cwd() paths, so file tracing would copy it into every server function.
  outputFileTracingExcludes: {
    "**": [".tmp/**"],
  },
  // The legal pages read content/legal at render time (src/lib/legal.ts).
  // Today they are fully prerendered, so nothing is read at runtime; if one
  // ever renders on demand, its server function still ships the markdown.
  // Keys are picomatch route globs: the brackets of [locale] are escaped.
  outputFileTracingIncludes: {
    "/\\[locale\\]/privacy": ["./content/legal/**/*.md"],
    "/\\[locale\\]/terms": ["./content/legal/**/*.md"],
    "/\\[locale\\]/cookies": ["./content/legal/**/*.md"],
    // AI prompts are read from disk per request (src/server/ai/prompts.ts).
    "/api/check": ["./src/server/ai/prompts/*.md"],
    "/api/now": ["./src/server/ai/prompts/*.md"],
  },
  partialPrefetching: true,
  experimental: {
    globalNotFound: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
