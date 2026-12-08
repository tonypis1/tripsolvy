import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // The real package throws outside React server; tests run in plain node.
      "server-only": fileURLToPath(
        new URL("./tests/stubs/server-only.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    // Lets the env modules load under test without a .env.local.
    env: { NEXT_PUBLIC_SITE_URL: "http://localhost:3000" },
    include: ["tests/unit/**/*.test.ts"],
    // Some tests `await import()` a route (and its whole module graph) inside the test
    // body, and PGlite starts per file: 5 s is too tight on a loaded machine.
    testTimeout: 15_000,
    hookTimeout: 15_000,
    // next-intl's navigation imports `next/navigation` without an extension, which
    // plain Node ESM cannot resolve; inlining lets Vite resolve it (render tests).
    server: { deps: { inline: ["next-intl"] } },
  },
});
