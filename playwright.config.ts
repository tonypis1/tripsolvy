import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  webServer: {
    command: "pnpm build && pnpm start",
    port: 3000,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      NEXT_PUBLIC_SITE_URL:
        process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
      // The waitlist e2e never calls real services: emails go to .tmp/emails.jsonl,
      // the database is the local PGlite one (empty DATABASE_URL counts as unset)
      // and the rate limiter is in memory (no Upstash variables).
      EMAIL_TRANSPORT: "log",
      DATABASE_URL: "",
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      KV_REST_API_URL: "",
      KV_REST_API_TOKEN: "",
      RESEND_API_KEY: "",
      // A fake PostHog key so the consent-gated analytics code runs; the e2e
      // tests intercept every request to the PostHog hosts (consent.spec.ts),
      // so nothing ever reaches PostHog.
      NEXT_PUBLIC_POSTHOG_KEY: "phc_e2e_test",
      // The closed-beta app is on, with the local auth stub (no Clerk keys, no
      // CLERK_SECRET_KEY, so AUTH_MODE resolves to stub).
      BETA_APP_ENABLED: "true",
      AUTH_MODE: "stub",
      CLERK_SECRET_KEY: "",
      // The per-photo opt-in checkbox is offered. The dummy Blob token only satisfies the
      // env check: no e2e test ticks the box against the real route (check.spec.ts
      // intercepts that request), so nothing is ever uploaded.
      PHOTO_OPT_IN_ENABLED: "true",
      BLOB_READ_WRITE_TOKEN: "e2e_dummy_token",
      // Checkout uses the fake Stripe gateway (the default off Vercel); pass.spec.ts
      // signs its webhook events with this test-only secret.
      STRIPE_PROVIDER: "fake",
      STRIPE_SECRET_KEY: "",
      STRIPE_WEBHOOK_SECRET: "whsec_e2e",
    },
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile-chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 360, height: 740 },
      },
    },
  ],
});
