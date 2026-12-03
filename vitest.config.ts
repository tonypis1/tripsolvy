import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Lets modules that import `@/env` load under test without a .env.local.
    env: { NEXT_PUBLIC_SITE_URL: "http://localhost:3000" },
    include: ["tests/unit/**/*.test.ts", "tests/lint/**/*.test.ts"],
  },
});
