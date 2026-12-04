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
