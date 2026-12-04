# Phase 1 — Public Website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A bilingual (EN/IT) public site in the "Notturno" brand on `tripsolvy.com` that explains TripSolvy and collects double-opt-in waitlist sign-ups, with consent-gated analytics, draft legal pages, SEO and Lighthouse mobile ≥ 90.

**Architecture:** Same single Next.js app (D13). Four blocks, each its own branch + worktree + PR approved by the founder (D8): **A** brand system and layout shell (+ Phase 0 carry-overs), **B** landing/pricing/FAQ + SEO, **C** waitlist (Neon + Drizzle + Resend + Upstash), **D** consent/analytics, legal pages, quality gates, go-live guides. Business logic (waitlist, consent) is pure and dependency-injected so it is unit-tested without network.

**Tech Stack:** Next.js 16.4.6, React 19.3.1, next-intl 4.16.2, Tailwind 4, Zod 4.6.7, Drizzle ORM + `@neondatabase/serverless` (tests: PGlite), Resend + React Email, `@upstash/ratelimit` + `@upstash/redis`, `posthog-js`, Lucide icons, Vitest 5.1.2, Playwright 1.65.1 (+ `@axe-core/playwright`), Lighthouse CI.

**Spec:** [`docs/superpowers/specs/2026-12-03-phase-1-public-site-design.md`](../specs/2026-12-03-phase-1-public-site-design.md) (approved, D31), plus [`PRODUCT_SPEC.md`](../../PRODUCT_SPEC.md), [`ARCHITECTURE.md`](../../ARCHITECTURE.md), [`CLAUDE.md`](../../../CLAUDE.md).

## Global Constraints

- Code/comments/commits in English, Conventional Commits; founder approves every PR; never push to `main`, merge, deploy to production, spend money or change DNS without founder OK.
- New dependencies: latest version that satisfies pnpm's minimum release age, exact pins; never `minimumReleaseAgeExclude`. Verify each library's current docs before use.
- `eslint.config.mjs` is never edited (protected by a local hook).
- Brand name only in `src/config/brand.ts`; UI text only in `messages/en.json` + `messages/it.json` (parity test); long legal content in `content/legal/{en,it}/*.md` (ruling: content, not UI strings).
- Env read only through `src/env/server.ts` (server-only) and `src/env/public.ts`.
- Brand tokens exactly: `--bg #0F1420`, `--surface #1A2133`, `--surface-2 #232C42`, `--text #F2F4F8`, `--muted #B6C2D6`, `--accent #FF7A3D`, `--accent-2 #3DD6C4`, `--danger #FF5A5F`, `--warning #FFC24B`; fonts Bricolage Grotesque (headings 700–800) + Figtree (400–600) via `next/font`; radius round.
- Voice: playful, second person; IT hero "E adesso? Te lo diciamo noi.", EN "What now? We'll tell you."
- Prices: Trip Pass €4.99 (72 h, one city), Check Pack €2.99 (5 scans), Annual €39/year, Group Pass €12.99 "arrives with Vote"; free: 3 Now + 3 Check, the first without an account. All VAT-inclusive EUR.
- Contact/sender email: `infots@tripsolvy.com` (D29). Legal controller: founder's full name + that email, no postal address (D30). The founder's full name is provided by the founder at Task 13; never invented.
- Waitlist: token TTL 48 h; resend at most every 10 min and 3 per 24 h per email; unconfirmed rows purged after 7 days; unsubscribe deletes the row and stores only `sha256(email)` in `waitlist_suppressions`; no raw IPs (HMAC hash only); previews send only to `WAITLIST_EMAIL_ALLOWLIST`.
- Consent cookies: `NEXT_LOCALE` 1 year (necessary), `ts_consent` 6 months; PostHog EU loaded only after analytics consent.
- Design skill `design-taste-frontend` applies to every page of Block B (no violet, no tilt, one section per screen, hover micro-motion, hero enters once, reduced-motion respected); the Now card animation cycle ≤ 4 s and pauses on hover/focus.
- Quality: WCAG 2.2 AA, 360 px → desktop, Lighthouse mobile ≥ 90 per public page.

## Review Focus

1. **Same email typed differently** (`" Anna@Example.COM "` vs `anna@example.com`) → one row, one confirmation flow. *(Task 9 test)*
2. **Double submit / refresh after submit** → one row, at most one email inside the 10-minute window, no error page. *(Task 9 + Task 11 tests)*
3. **Confirm link clicked twice, after expiry, or after unsubscribing** → a friendly localized page, never a 500. *(Task 11 e2e)*
4. **JavaScript disabled or blocked** → the waitlist form still submits (server action, progressive enhancement) and the consent banner never hides page content. *(Task 11 + Task 12 e2e)*
5. **Italian visitor end to end** → `/it` UI, form errors, confirmation email, confirm page and legal pages all in Italian; switching language keeps the current page. *(Task 4 + Task 10 + Task 11 tests)*

---

## Block A — Brand system and shell (branch `feat/p1-brand-shell`)

### Task 1: Phase 0 carry-overs

**Files:**
- Modify: `vitest.config.ts` → rename to `vitest.config.mts`; `tests/unit/brand-guard.test.ts` (root from `import.meta.url`); `src/config/brand.ts` (`supportEmail`); `src/proxy.ts` (matcher); `src/app/[locale]/not-found.tsx`, `src/app/[locale]/[...rest]/page.tsx`
- Test: `tests/unit/brand.test.ts`, `tests/e2e/not-found.spec.ts`

**Interfaces:**
- Produces: `brand.supportEmail === "infots@tripsolvy.com"`.

- [ ] **Step 1: Failing tests**
  - `brand.test.ts`: `expect(brand.supportEmail).toBe("infots@tripsolvy.com")`.
  - `not-found.spec.ts` (fresh `next start`, first request, no warm-up): `GET /en/de` → status 404 **and** the raw HTML (`await response.text()`) contains `Page not found`; `GET /it/xyz` raw HTML contains `Pagina non trovata`; `GET /nope.txt` → 404.
- [ ] **Step 2:** Run `pnpm test && pnpm test:e2e` → FAIL.
- [ ] **Step 3: Implement.** Rename vitest config to `.mts` (removes the Vite CJS warning). Brand guard derives the repo root from `fileURLToPath(new URL("../../", import.meta.url))`. Make the 404 text server-rendered (not dependent on client-side RSC resume). For dotted paths: narrow the proxy matcher so only real static files are excluded (`_next`, `_vercel`, `api`, `favicon.ico`, `robots.txt`, `sitemap.xml`, `opengraph-image*`, files under `/images/`), letting unknown dotted paths reach locale routing and the localized catch-all 404. Verify the first-request status with a fresh server.
- [ ] **Step 4:** `pnpm check && pnpm test:e2e` → PASS, test output free of the Vite warning.
- [ ] **Step 5: Commit** — `fix: server-render 404s, return 404 for unknown dotted paths, tidy test config`

### Task 2: Split environment (server vs public) and site URL

**Files:**
- Create: `src/env/server.ts`, `src/env/public.ts`, `src/env/site-url.ts`
- Delete: `src/env.ts` (update every import, `next.config.ts`, `src/app/api/health/route.ts`)
- Modify: `.env.example`, `vitest.config.mts`, `playwright.config.ts`
- Test: `tests/unit/env.test.ts` (rewrite), `tests/unit/site-url.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // src/env/server.ts — first line: import "server-only";
  export function parseServerEnv(src: Record<string, string | undefined>): ServerEnv; // throws EnvError
  export const serverEnv: ServerEnv;
  type ServerEnv = {
    NODE_ENV: "development" | "test" | "production";
    VERCEL_ENV?: "production" | "preview" | "development";
    VERCEL_URL?: string; VERCEL_PROJECT_PRODUCTION_URL?: string; VERCEL_GIT_COMMIT_SHA?: string;
    DATABASE_URL?: string; RESEND_API_KEY?: string; UPSTASH_REDIS_REST_URL?: string; UPSTASH_REDIS_REST_TOKEN?: string;
    CRON_SECRET?: string; IP_HASH_SECRET?: string; WAITLIST_EMAIL_ALLOWLIST?: string; // comma-separated
    EMAIL_TRANSPORT: "resend" | "log"; // default "log" outside production
  };
  // src/env/public.ts — safe for client components; only NEXT_PUBLIC_*
  export const publicEnv: { NEXT_PUBLIC_SITE_URL: string; NEXT_PUBLIC_POSTHOG_KEY?: string; NEXT_PUBLIC_POSTHOG_HOST: string };
  export class EnvError extends Error { readonly variables: string[] }
  // src/env/site-url.ts
  export function resolveSiteUrl(env: { VERCEL_ENV?: string; VERCEL_URL?: string; NEXT_PUBLIC_SITE_URL: string }): string;
  ```
- Production requires `DATABASE_URL`, `RESEND_API_KEY`, `UPSTASH_*`, `CRON_SECRET`, `IP_HASH_SECRET` **only when** `VERCEL_ENV === "production"`; previews/dev may omit them (features degrade per later tasks). `NEXT_PUBLIC_POSTHOG_HOST` default `https://eu.i.posthog.com` (verify current EU host).

- [ ] **Step 1: Failing tests**
  - `parseServerEnv` with `VERCEL_ENV: "production"` and no `RESEND_API_KEY` → `EnvError` whose `variables` contains `"RESEND_API_KEY"`; with `VERCEL_ENV: "preview"` and no secrets → succeeds, `EMAIL_TRANSPORT === "log"`.
  - `resolveSiteUrl({ VERCEL_ENV: "preview", VERCEL_URL: "x-y.vercel.app", NEXT_PUBLIC_SITE_URL: "https://tripsolvy.com" })` → `"https://x-y.vercel.app"`; `VERCEL_ENV: "production"` → `"https://tripsolvy.com"`; no `VERCEL_ENV` → `NEXT_PUBLIC_SITE_URL`.
  - `src/env/server.ts` starts with `import "server-only";`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement with Zod and the `server-only` package; empty strings treated as unset; `.env.example` documents every variable (no secret values).
- [ ] **Step 4:** `pnpm check && pnpm build && pnpm test:e2e` → PASS (`/api/health` unchanged).
- [ ] **Step 5: Commit** — `refactor: split env into server-only and public modules`

### Task 3: Design tokens, fonts, light/dark themes

**Files:**
- Create: `src/styles/tokens.css`, `src/lib/contrast.ts`, `src/app/fonts.ts`, `src/components/theme/ThemeScript.tsx`, `src/components/theme/ThemeToggle.tsx`
- Modify: `src/app/globals.css`, `src/app/[locale]/layout.tsx`
- Test: `tests/unit/contrast.test.ts`, `tests/e2e/theme.spec.ts`

**Interfaces:**
- Produces: CSS custom properties (Global Constraints values for dark; light theme under `[data-theme="light"]` and `@media (prefers-color-scheme: light)` when no explicit choice); Tailwind theme mapping (`bg-bg`, `bg-surface`, `text-muted`, `text-accent`, …); `export function contrastRatio(hexA: string, hexB: string): number`; `<ThemeToggle />` (client) storing `"dark" | "light" | "system"` in `localStorage` key `ts_theme`; `ThemeScript` sets `data-theme` before paint.
- Light theme values are the builder's call within WCAG AA: warm off-white ground, accents darkened until every text pair passes.

- [ ] **Step 1: Failing tests**
  - `contrast.test.ts` (parse `tokens.css` so tokens and test cannot drift): `contrastRatio("#F2F4F8","#0F1420") >= 4.5`; `("#B6C2D6","#0F1420") >= 4.5`; `("#B6C2D6","#1A2133") >= 4.5`; button text `("#0F1420","#FF7A3D") >= 4.5`; `("#3DD6C4","#0F1420") >= 3`; and every light-theme text pair ≥ 4.5.
  - `theme.spec.ts`: `colorScheme: "light"` → light tokens; toggling to dark persists across reload; computed `<html>` background on first paint already equals the chosen theme.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; fonts with `next/font/google` (`Bricolage_Grotesque`, `Figtree`, subsets `latin`, `latin-ext`, `display: "swap"`) as CSS variables; remove Geist and the `Arial` override.
- [ ] **Step 4:** `pnpm check && pnpm test:e2e` → PASS.
- [ ] **Step 5: Commit** — `feat: add Notturno design tokens, fonts and light/dark themes`

### Task 4: Layout shell (header, footer, base components)

**Files:**
- Create: `src/components/layout/{Header,Footer,LanguageSwitcher,SkipLink}.tsx`, `src/components/ui/{Button,Card,Container}.tsx`, minimal placeholder `src/app/[locale]/pricing/page.tsx`
- Modify: `src/app/[locale]/layout.tsx`, `messages/{en,it}.json` (`Nav.*`, `Footer.*`)
- Test: `tests/e2e/shell.spec.ts`

**Interfaces:**
- Produces: `<Button variant="primary" | "secondary" href?>` (primary = tangerine with dark text, pill), `<Card interactive?>` (2 px lift on hover when interactive, none under reduced motion), `<Container>` (16 px side gutters on mobile, max width 1200 px); Header: wordmark from `brand.name` ("solvy" in accent), links Pricing, FAQ, CTA → `/{locale}#waitlist`; Footer: `LanguageSwitcher` (keeps the current path), `ThemeToggle`, links privacy/terms/cookies, `brand.supportEmail`, a "Cookie settings" button with `data-consent-open` (wired in Task 12), a photo-credits slot.

- [ ] **Step 1: Failing tests:** first Tab focuses the skip link and Enter moves focus to `<main>`; on `/en/pricing` switching to IT lands on `/it/pricing` (Review Focus 5); footer shows `infots@tripsolvy.com`; at 360 px `document.documentElement.scrollWidth <= 360`; header CTA has an accessible name in both locales.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement with `lucide-react`, Task 3 tokens, text from messages only.
- [ ] **Step 4:** `pnpm check && pnpm test:e2e` → PASS.
- [ ] **Step 5: Commit** — `feat: add layout shell with header, footer and base components`
- [ ] **Step 6:** Block A PR (founder approval).

---

## Block B — Landing, pricing, FAQ, SEO (branch `feat/p1-pages`)

### Task 5: Landing page

**Files:**
- Create: `src/app/[locale]/page.tsx` (replace placeholder), `src/components/landing/{Hero,HowItWorks,NowSection,CheckSection,VoteSection,ComingSoon,PricingTeaser,FaqTeaser,WaitlistSection}.tsx`, `src/components/mocks/{PhoneFrame,NowCard,NowCardCarousel,CheckVerdictMock,VoteSwipeMock}.tsx`, `public/images/cities/*` (licensed photos), `src/config/photo-credits.ts`
- Modify: `messages/{en,it}.json` (`Landing.*`)
- Test: `tests/e2e/landing.spec.ts`

**Interfaces:**
- Consumes: Task 4 components; `PRICES`, `formatPrice` (Task 6 — create `src/config/pricing.ts` and `src/lib/format-price.ts` here with Task 6's exact shape if Task 6 is not done yet).
- Produces: `WaitlistSection` renders `<section id="waitlist">` with a slot for `<WaitlistForm />` (Task 11); until then heading + "coming soon" text.

- [ ] **Step 1:** Load and follow the `design-taste-frontend` skill for this page. Write all EN/IT copy into messages first, per spec §5.5 and §6.1: h1 = the voice line; the first screen names the category, the 5 cities and "1–3 nights".
- [ ] **Step 2: Failing tests** (`landing.spec.ts`): `/it` h1 contains "E adesso?"; `/en` h1 contains "What now?"; sections with ids `how`, `now`, `check`, `vote`, `coming`, `pricing`, `faq`, `waitlist` exist in that order; Check section contains the estimate disclaimer from messages; the example place card contains a visually-hidden "example" label; with `reducedMotion: "reduce"` the Now carousel shows one card and runs no animation; hovering the carousel pauses it (index unchanged after 5 s); pricing teaser shows `€4.99`, `€2.99`, `€39` on `/en` and `4,99 €`, `2,99 €`, `39 €` on `/it`; no element has a rotate transform.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4:** Build to the skill's rules; app mocks are HTML/CSS with fictional example content only; city photos licensed (Unsplash licence), credits in the footer slot from `photo-credits.ts`.
- [ ] **Step 5:** `pnpm check && pnpm test:e2e`; run the design skill's checks and gate on the built page until `GATE: PASS` (any waiver recorded with its reason in the report).
- [ ] **Step 6: Commit** — `feat: build Notturno landing page`

### Task 6: Pricing and FAQ pages

**Files:**
- Create: `src/config/pricing.ts`, `src/lib/format-price.ts`, `src/app/[locale]/pricing/page.tsx` (replace placeholder), `src/app/[locale]/faq/page.tsx`, `src/components/faq/FaqList.tsx`
- Modify: `messages/{en,it}.json` (`Pricing.*`, `Faq.items.*` — ~10 items per spec §6.3)
- Test: `tests/unit/format-price.test.ts`, `tests/e2e/pricing-faq.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  export const PRICES = {
    tripPass: { cents: 499, hours: 72 }, checkPack: { cents: 299, scans: 5 },
    annual: { cents: 3900 }, groupPass: { cents: 1299, people: 8, availableWithVote: true },
  } as const;
  export const FREE_TIER = { now: 3, check: 3, anonymousFirst: 1 } as const;
  export function formatPrice(cents: number, locale: "en" | "it"): string; // whole euros without decimals
  ```
- [ ] **Step 1: Failing tests** (normalize ` `/` ` to spaces before asserting): `formatPrice(499,"en") === "€4.99"`, `formatPrice(499,"it") === "4,99 €"`, `formatPrice(3900,"en") === "€39"`, `formatPrice(3900,"it") === "39 €"`; e2e: `/it/pricing` shows the Group Pass "arriva con Vote" note and "i pagamenti aprono con la beta"; FAQ uses `<details>/<summary>` (works without JS) and every question has a non-empty answer; the landing FAQ teaser links to `/{locale}/faq`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement (landing teaser uses `PRICES` + `formatPrice`). **Step 4:** `pnpm check && pnpm test:e2e` → PASS.
- [ ] **Step 5: Commit** — `feat: add pricing and FAQ pages`

### Task 7: SEO (metadata, sitemap, robots, OG images, JSON-LD)

**Files:**
- Create: `src/lib/seo.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/[locale]/opengraph-image.tsx`, `src/components/seo/JsonLd.tsx`
- Modify: every page's `generateMetadata`
- Test: `tests/unit/seo.test.ts`, `tests/e2e/seo.spec.ts`

**Interfaces:**
- Consumes: `resolveSiteUrl` (Task 2).
- Produces: `export function buildMetadata(args: { locale: Locale; path: string; title: string; description: string; siteUrl: string }): Metadata` → canonical `${siteUrl}/${locale}${path}`, `alternates.languages` `{ en, it, "x-default": en }`, OG/Twitter with the locale's OG image.
- [ ] **Step 1: Failing tests:** `buildMetadata({ locale: "it", path: "/pricing", siteUrl: "https://tripsolvy.com", … }).alternates.canonical === "https://tripsolvy.com/it/pricing"`; sitemap lists `/en`, `/it`, `/en/pricing`, `/it/pricing`, `/en/faq`, `/it/faq` and the legal pages; `robots` returns `disallow: "/"` when `VERCEL_ENV !== "production"` and allows all + the sitemap URL in production; e2e: `/it` has `<link rel="alternate" hreflang="en">`, JSON-LD `Organization` with `email: "infots@tripsolvy.com"`, and `og:image` responds 200 `image/png`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat: add SEO metadata, sitemap, robots and OG images`
- [ ] **Step 6:** Block B PR.

---

## Block C — Waitlist (branch `feat/p1-waitlist`)

### Task 8: Database (Drizzle + Neon) and schema

**Files:**
- Create: `drizzle.config.ts`, `src/server/db/{client.ts,schema.ts}`, `drizzle/` (generated migrations), `tests/helpers/test-db.ts`
- Modify: `package.json` scripts (`db:generate`, `db:migrate`), `README.md` (migrations)
- Test: `tests/unit/db-schema.test.ts`

**Interfaces:**
- Produces (`schema.ts`):
  ```ts
  waitlist: { id uuid pk default random, email text unique not null, locale text not null ('en'|'it'),
    nextCity text null ('rome'|'paris'|'barcelona'|'lisbon'|'amsterdam'|'other'),
    travelParty text null ('solo'|'couple'|'friends'|'family'|'work'|'other'),
    tokenHash text not null, tokenExpiresAt timestamptz not null, lastSentAt timestamptz null,
    sends24h integer not null default 0, sendsWindowStart timestamptz null,
    confirmedAt timestamptz null, consentTextVersion text not null, ipHash text null, createdAt timestamptz default now() }
  waitlistSuppressions: { emailHash text pk, createdAt timestamptz default now() }
  ```
  `client.ts` (server-only): `export function getDb(): Db` (Neon serverless driver, `DATABASE_URL`); `tests/helpers/test-db.ts`: `export async function createTestDb(): Promise<Db>` (PGlite with migrations applied).
- [ ] **Step 1: Failing test:** with `createTestDb()`, inserting two rows with the same email throws a unique violation; inserting a duplicate suppression hash throws.
- [ ] **Step 2:** FAIL. **Step 3:** Implement; generate the first migration with drizzle-kit. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat: add Drizzle schema for waitlist`

### Task 9: Waitlist domain logic (pure, injected)

**Files:**
- Create: `src/server/waitlist/{service.ts,tokens.ts,normalize.ts,types.ts,repository.ts}`
- Test: `tests/unit/waitlist-service.test.ts`

**Interfaces:**
- Consumes: Task 8 `Db`.
- Produces:
  ```ts
  export const WAITLIST_RULES = { tokenTtlHours: 48, resendCooldownMinutes: 10, maxSendsPer24h: 3, purgeUnconfirmedAfterDays: 7 } as const;
  export const CONSENT_TEXT_VERSION = "2026-12-04";
  export function normalizeEmail(raw: string): string; // trim + lowercase
  export function hashEmail(email: string): string; // sha256 hex of the normalized email
  export function newToken(): { token: string; tokenHash: string }; // 32 random bytes base64url; sha256 hex
  type Deps = { repo: WaitlistRepository; mailer: Mailer; now: () => Date; rateLimit: (key: string) => Promise<boolean>; baseUrl: string };
  export async function subscribe(input: SubscribeInput, deps: Deps): Promise<{ ok: true } | { ok: false; error: "invalid_email" | "consent_required" | "rate_limited" }>;
  export async function confirm(token: string, deps: Deps): Promise<"confirmed" | "already_confirmed" | "expired" | "invalid">;
  export async function unsubscribe(token: string, deps: Deps): Promise<"unsubscribed" | "invalid">;
  export async function purgeUnconfirmed(deps: Deps): Promise<number>;
  type SubscribeInput = { email: string; locale: "en" | "it"; nextCity?: string; travelParty?: string; consent: boolean; honeypot?: string; ipHash?: string };
  type Mailer = { sendConfirmation(args: { to: string; locale: "en" | "it"; confirmUrl: string; unsubscribeUrl: string }): Promise<void> };
  ```
  `confirmUrl = ${baseUrl}/${locale}/waitlist/confirm?token=…`, `unsubscribeUrl = ${baseUrl}/${locale}/waitlist/unsubscribe?token=…` — one token per email serves both links (ruling).
- Behaviour (spec §7): honeypot filled → `{ ok: true }`, nothing stored or sent; already confirmed → `{ ok: true }`, no email; pending within cooldown → `{ ok: true }`, no email; pending after cooldown and fewer than 3 sends in the current 24 h window → new token + email; the 24 h window resets; a suppressed address may subscribe again (row + email), and only `confirm` removes the suppression; `confirm` of an already-confirmed row returns `already_confirmed` even if the token TTL passed.
- [ ] **Step 1: Failing tests** (one `it` each, PGlite DB + fake mailer + fixed clock): `" Anna@Example.COM "` → one row `anna@example.com` (Review Focus 1); two subscribes 1 s apart → one row, one email (Review Focus 2); after 11 min → second email; a fourth send inside 24 h is skipped silently; confirm valid → `"confirmed"` with `confirmedAt` set; confirm twice → `"already_confirmed"`; confirm after 49 h → `"expired"`; unknown token → `"invalid"`; unsubscribe → row deleted and `hashEmail` stored; confirm after unsubscribe → `"invalid"` (Review Focus 3); `consent: false` → `consent_required`; malformed email → `invalid_email`; `rateLimit` false → `rate_limited`; `purgeUnconfirmed` deletes only pending rows older than 7 days.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat: add waitlist domain logic with double opt-in rules`

### Task 10: Email (Resend + React Email, allowlist, log transport)

**Files:**
- Create: `src/server/email/{mailer.ts,templates/ConfirmEmail.tsx}`
- Modify: `messages/{en,it}.json` (`Email.confirm.*`)
- Test: `tests/unit/mailer.test.ts`

**Interfaces:**
- Consumes: `ServerEnv` (Task 2), `Mailer` (Task 9).
- Produces: `export function createMailer(env: ServerEnv, deps?: { resend?: ResendLike; logSink?: (msg: SentEmail) => void }): Mailer`. `EMAIL_TRANSPORT=log` writes `{ to, subject, html, text, confirmUrl, unsubscribeUrl }` to `logSink` (default: append to `.tmp/emails.jsonl`, git-ignored, used by e2e); `resend` sends from and reply-to `"<brand.name> <infots@tripsolvy.com>"`; when `VERCEL_ENV === "preview"`, recipients not in `WAITLIST_EMAIL_ALLOWLIST` are dropped (logged, not sent).
- [ ] **Step 1: Failing tests:** IT subject and body are Italian and contain both URLs (Review Focus 5); EN likewise; preview + non-allow-listed recipient → Resend client not called; production → called once with `from` containing `infots@tripsolvy.com`; a plain-text part is present.
- [ ] **Step 2:** FAIL. **Step 3:** Implement (Resend client injected and mocked). Check whether Resend offers an EU sending region and use it if available; record the finding in the report. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat: add localized confirmation email with Resend`

### Task 11: Waitlist UI, routes, rate limit, purge cron

**Files:**
- Create: `src/components/waitlist/WaitlistForm.tsx`, `src/app/[locale]/waitlist/actions.ts`, `src/app/[locale]/waitlist/confirm/page.tsx`, `src/app/[locale]/waitlist/unsubscribe/page.tsx`, `src/app/api/cron/waitlist-purge/route.ts`, `src/server/rate-limit.ts`, `src/server/ip-hash.ts`
- Modify: `vercel.json` (`crons`), `messages/{en,it}.json` (`Waitlist.*`), `WaitlistSection` (Task 5), `.gitignore` (`.tmp/`)
- Test: `tests/e2e/waitlist.spec.ts`, `tests/unit/rate-limit.test.ts`, `tests/unit/cron-route.test.ts`

**Interfaces:**
- Consumes: Tasks 2, 9, 10.
- Produces: `export function createRateLimiter(env: ServerEnv): (key: string) => Promise<boolean>` — Upstash sliding window, 5 requests / 10 min per key (keys `ip:<hash>` and `email:<hash>`; ruling), in-memory fallback when Upstash env is absent outside production; `export function hashIp(ip: string, secret: string): string` (HMAC-SHA256 hex); `GET /api/cron/waitlist-purge` requires `Authorization: Bearer ${CRON_SECRET}` (401 otherwise), runs `purgeUnconfirmed`, returns `{ deleted: number }`; `vercel.json` cron `0 3 * * *`.
- [ ] **Step 1: Failing tests**
  - e2e (`EMAIL_TRANSPORT=log`, test DB): on `/it` fill email, both selects and consent → Italian success message; read the latest entry in `.tmp/emails.jsonl`, open `confirmUrl` → confirmed page ("ci sei"); open again → already-confirmed page; open `unsubscribeUrl` → unsubscribed page; open `confirmUrl` again → invalid page with status 200 (Review Focus 3); submitting without consent → Italian error under the checkbox linked by `aria-describedby`; with `javaScriptEnabled: false` the form submits and shows the success state (Review Focus 4); double-click submit → exactly one new log entry (Review Focus 2).
  - unit: cron route without or with a wrong bearer → 401; with the right bearer → 200 `{ deleted }`; fallback limiter allows 5 and refuses the 6th within 10 min.
- [ ] **Step 2:** FAIL. **Step 3:** Implement: native `<form action={serverAction}>` enhanced with `useActionState`, visible labels, submit button disabled while pending. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat: add waitlist form, confirmation pages and purge cron`
- [ ] **Step 6:** Block C PR. The PR description lists what the founder must set up: Neon via the Vercel integration, Upstash via the Vercel Marketplace, `RESEND_API_KEY`, `CRON_SECRET`, `IP_HASH_SECRET`, `WAITLIST_EMAIL_ALLOWLIST` for previews — free tiers only (verify current terms); anything paid needs founder OK.

---

## Block D — Consent, analytics, legal, quality, go-live (branch `feat/p1-consent-legal`)

### Task 12: Consent banner and consent-gated PostHog

**Files:**
- Create: `src/lib/consent.ts`, `src/components/consent/{ConsentBanner,ConsentSettings}.tsx`, `src/lib/analytics.ts`, `src/components/analytics/AnalyticsProvider.tsx`
- Modify: `src/app/[locale]/layout.tsx`, `messages/{en,it}.json` (`Consent.*`), Footer button (`data-consent-open`)
- Test: `tests/unit/consent.test.ts`, `tests/e2e/consent.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  export const CONSENT_COOKIE = "ts_consent"; export const CONSENT_MAX_AGE_DAYS = 182;
  export type Consent = { v: 1; analytics: boolean; decidedAt: string };
  export function parseConsent(raw: string | undefined): Consent | null;
  export function serializeConsent(c: Consent): string;
  export type AnalyticsEvent = "landing_viewed" | "waitlist_submitted" | "waitlist_confirmed" | "cta_clicked" | "locale_switched" | "pricing_viewed" | "faq_opened";
  export function track(event: AnalyticsEvent, props?: Record<string, string | number | boolean>): void; // no-op without consent
  ```
  PostHog initialised only after `analytics: true`: EU host from `publicEnv`, `autocapture: false`, `capture_pageview: false`, `disable_session_recording: true`; no props with email or free text.
- [ ] **Step 1: Failing tests**
  - unit: `serializeConsent`/`parseConsent` round-trip; malformed or other-version cookie → `null`; `track` before consent never calls the client.
  - e2e: first visit shows "Reject" and "Accept" with identical computed font-size, padding and dimensions; zero requests to the PostHog host before a choice (`page.route` counter); after Reject + reload → no banner and still zero PostHog requests; after Accept → PostHog requests occur and a waitlist submit captures `waitlist_submitted`; footer "Cookie settings" reopens the settings; at 360 px the banner's box does not overlap the h1; with JS disabled the content is fully visible (Review Focus 4).
- [ ] **Step 2:** FAIL. **Step 3:** Implement and wire `track` in the landing CTA, language switcher, pricing/FAQ pages and waitlist success/confirm. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat: add consent banner and consent-gated analytics`

### Task 13: Legal pages (drafts for lawyer review)

**Files:**
- Create: `content/legal/{en,it}/{privacy,terms,cookies}.md`, `src/lib/legal.ts`, `src/app/[locale]/{privacy,terms,cookies}/page.tsx`, `src/components/legal/DraftBanner.tsx`, `src/config/legal.ts`
- Test: `tests/unit/legal.test.ts`, `tests/e2e/legal.spec.ts`

**Interfaces:**
- Produces: `export const LEGAL = { reviewedByLawyer: false, controllerName: string, contactEmail: brand.supportEmail, lastUpdated: string }` — **the controller (orchestrating session) asks the founder for their full legal name before this task is dispatched**; it is never invented. `export async function getLegalDoc(locale: Locale, slug: "privacy" | "terms" | "cookies"): Promise<{ title: string; html: string }>` (markdown → sanitized HTML at build).
- Content: privacy = controller identity and contact, data collected (waitlist fields, `ip_hash`, consent cookie, analytics after consent), purposes and legal bases, retention (pending 7 days; confirmed until unsubscribe or end of beta recruitment; suppression hash kept to honour the opt-out), processors with regions (Vercel, Neon, Resend, Upstash, PostHog EU — verify each), rights via `infots@tripsolvy.com`, complaint to the Garante; cookies = `NEXT_LOCALE` (1 year, necessary), `ts_consent` (6 months, necessary), PostHog cookies (analytics, after consent), `ts_theme` (localStorage, preference); terms = minimal pre-launch terms (no purchases).
- [ ] **Step 1: Failing tests:** every slug exists in both locales; every doc contains `LEGAL.contactEmail`; the cookies doc mentions `NEXT_LOCALE` and `ts_consent`; e2e: while `reviewedByLawyer` is false every legal page shows the draft banner (EN "Draft — under legal review", IT "Bozza — in revisione legale"); pages render without JS.
- [ ] **Step 2:** FAIL. **Step 3:** Implement and write the drafts. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `docs: add draft legal pages for lawyer review`

### Task 14: Quality gates in CI (accessibility + Lighthouse)

**Files:**
- Create: `tests/e2e/a11y.spec.ts`, `lighthouserc.json`
- Modify: `.github/workflows/ci.yml` (new job `lighthouse`, actions pinned to SHAs like the existing ones), `package.json` scripts

**Interfaces:**
- `a11y.spec.ts`: `@axe-core/playwright` on `/en`, `/it`, `/en/pricing`, `/it/faq`, `/en/privacy`, in both themes → zero WCAG 2.2 A/AA violations.
- `lighthouserc.json`: collect from a local production build (`pnpm build && pnpm start`), mobile preset, URLs `/en`, `/it`, `/en/pricing`, `/en/faq`; assert `performance`, `accessibility`, `best-practices`, `seo` each ≥ 0.9.
- [ ] **Step 1:** Write the spec and config. **Step 2:** Run locally; fix every violation or score below threshold in the owning component. **Step 3:** CI green on the PR.
- [ ] **Step 4: Commit** — `ci: add accessibility and Lighthouse checks`

### Task 15: Go-live guides and launch checklist

**Files:**
- Create: `docs/guides/dns-hostinger.it.md`, `docs/guides/resend-setup.it.md`, `docs/guides/go-live-checklist.it.md`
- Modify: `docs/guides/vercel-setup.it.md` (custom domain + Pro), `CLAUDE.md` (Phase 1 stack and conventions), `docs/PLAN.md` + `docs/PLAN.it.md` (Phase 1 status)

**Interfaces:**
- Guides in simple Italian, click-paths verified against current Vercel, Resend and Hostinger docs (URLs cited): Vercel custom domain + `www` redirect and the DNS records to add at Hostinger; Resend domain with SPF/DKIM/DMARC at Hostinger; the env vars to set; Vercel Pro upgrade (OK given, D15 — confirm current price); lawyer hand-off (which pages, what to check) and switching `LEGAL.reviewedByLawyer` to `true`.
- Checklist: production smoke test (waitlist end to end with a real inbox, consent, both locales, Lighthouse on the production URL, `/api/health` commit).
- [ ] **Step 1:** Write guides and checklist. **Step 2:** Verify every link. **Step 3: Commit** — `docs: add go-live guides for domain, email and launch`
- [ ] **Step 4:** Block D PR. The go-live itself runs as founder steps plus a Claude smoke test, each production action only on the founder's explicit OK.

---

## Phase 1 exit (check-in with founder)
All four PRs merged; production on `tripsolvy.com` after lawyer approval and Vercel Pro; smoke test passed. Check-in: what was done, links, recurring costs (Vercel Pro ≈ $20/month + free tiers), waitlist status, next = Phase 2 plan, open questions.
