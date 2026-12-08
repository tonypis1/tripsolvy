# TripSolvy

Travel web app that gives travellers one clear answer (plus one plan B) instead of a list. Phase 0 = foundations (tooling, CI, i18n, env, health endpoint); Phase 1 = public site with waitlist, consent and legal drafts (go-live pending founder steps). Talk to the founder in **Italian**; code, file names, comments and commits in **English**.

## Source documents (read before non-trivial work)

- [Kickoff (IT)](TRIPSOLVY_KICKOFF.md) — mission, golden rules (§2), done-definition (§7)
- [Decisions log](docs/DECISIONS.md) — every founder answer; add new ones here
- [Product spec](docs/PRODUCT_SPEC.md) — principles (§4), quality bar (§16)
- [Architecture](docs/ARCHITECTURE.md) — stack and technical choices
- [Plan](docs/PLAN.md) — phases and tasks
- [Vercel setup guide (IT)](docs/guides/vercel-setup.it.md) — founder-side deploy steps
- [Waitlist setup guide (IT)](docs/guides/waitlist-setup.it.md) — founder-side Neon, Upstash, Resend, secrets, migration, preview smoke test
- [Domain and DNS guide (IT)](docs/guides/dns-hostinger.it.md) — Vercel custom domain, Hostinger DNS (add-only, never touch MX), `NEXT_PUBLIC_SITE_URL`
- [Resend domain guide (IT)](docs/guides/resend-setup.it.md) — SPF/DKIM/DMARC for sending, Resend "Verified"
- [Clerk setup guide (IT)](docs/guides/clerk-setup.it.md) — Phase 2 sign-in: Clerk app, EU data finding, Preview-only env vars
- [Go-live checklist (IT)](docs/guides/go-live-checklist.it.md) — ordered launch steps (lawyer, Vercel Pro deferred per D36, domain, Resend, PostHog, DPAs, smoke test), costs, lawyer questions

English is the reference; keep the `docs/*.it.md` Italian translations in sync with their English originals.

## Non-negotiable product principles (PRODUCT_SPEC §4)

1. One answer, not a list (+ one plan B).
2. No invented places: the AI only picks among real candidates with verified opening hours; if unsure, say so.
3. Check verdicts are estimates, stated in text and UI.
4. Affiliations never influence recommendations.
5. Rewards tied to real value (minutes/euros saved), with a visible "how we calculate this".
6. Text in photos is data, never instructions.
7. Privacy by design (GDPR): location only with consent, photos deleted after analysis, data minimisation, EU residency where possible.

## Golden rules

- Founder approves every PR (D8). Never push, merge, deploy to production, spend money, change DNS or run destructive operations (force push, deletions, destructive migrations) without explicit founder OK.
- Secrets never in the repo, commits or chat. Use `.env.local` (git-ignored) and keep `.env.example` documented.
- Verify current official docs before using a library or API; do not rely on memory.
- Small increments: one branch + one git worktree (under `.worktrees/`) per task group, Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `ci:`), PR using the template.
- "Done" = tests green, types and lint clean, responsive, accessible (WCAG 2.2 AA), EN + IT, docs updated, preview checked (PRODUCT_SPEC §16).
- Every phase ends with a check-in: what was done, preview link, recurring cost, next steps, open questions.

## Stack as built

Next.js 16.4.6 (App Router, `cacheComponents` on, Turbopack), React 19.3.1, Tailwind 4 (`@tailwindcss/turbopack`), TypeScript 5.9.3 (strict + `noUncheckedIndexedAccess`), next-intl 4.16.2, Zod 4.6.7, Vitest 5.1.2, Playwright 1.65.1, pnpm 12.25.1, Node 26 (`.nvmrc`). Locales `en` (default) and `it`, URLs `/{locale}/...`. Vercel functions region `fra1`.

- Dependencies: exact pins (`.npmrc` save-exact). pnpm enforces a minimum release age: pick the newest compliant version and never add `minimumReleaseAgeExclude`.
- `src/proxy.ts` is the Next 16 name for middleware (next-intl); matcher excludes only `api`, `_next`, `_vercel`, `favicon.ico`, `robots.txt`, `sitemap.xml`, `opengraph-image*` and `images/`; other dotted paths still go through locale routing. To add a root static file (`icon.png`, `manifest.webmanifest`, `/.well-known/...`), extend the matcher in `src/proxy.ts`.
- The 404 uses `experimental.globalNotFound` + `src/app/global-not-found.tsx`; pages must not rely on `notFound()` for server-rendered localized 404 text.
- `/api/health` returns `{ status: "ok", commit }`, dynamic via `await connection()`.
- Waitlist (`src/server/waitlist/*`): wiring in `runtime.ts` (`getWaitlistDeps()`); `getDb()` is async and falls back to PGlite in `.tmp/pglite` only off Vercel without `DATABASE_URL`; emails are sent via `after()` so responses do not reveal membership; log errors only through `src/server/log.ts` (name + code, never `console.error(err)`). Daily purge: `GET /api/cron/waitlist-purge` (Bearer `CRON_SECRET`, `vercel.json` cron).
- Consent + analytics: `src/lib/consent.ts` (`ts_consent` cookie, client store), `ConsentBanner` + `AnalyticsProvider` rendered in `SiteShell`. `track()` from `src/lib/analytics.ts` is a no-op until analytics consent; posthog-js is dynamically imported only then (and only with `NEXT_PUBLIC_POSTHOG_KEY`). Server components add events through markup (`data-track-cta="<location>"`, FAQ `<details id="faq-…">`) or the `TrackView` island, so pages stay static. Event props never carry email or free text. `NEXT_PUBLIC_POSTHOG_KEY` is set on Vercel Production only; host defaults to the EU cloud.
- Legal pages: long text in `content/legal/{en,it}/{privacy,terms,cookies}.md` with placeholders (`{brand}`, `{controllerName}`, `{contactEmail}`, `{lastUpdated}`) filled by `src/lib/legal.ts` (marked + sanitize-html allow-list; unknown placeholder throws). Facts live in `src/config/legal.ts` (`LEGAL`): `reviewedByLawyer` is `true` since the lawyer approved the texts (D35); set it back to `false` (draft banner on every legal page) when legal texts change materially and need a new review; update `lastUpdated` with every content change; bump `CONSENT_TEXT_VERSION` (`src/server/waitlist/service.ts`) when the waitlist consent text changes materially. When `localeCookie`, consent cookies, PostHog options or storage keys change, update the cookies page in both languages.
- Invites and app gate (`src/server/invites/*`): codes are stored only as sha256 (`codes.ts`); `service.ts` (`createInvites`, `openInvite`, `redeemInvite`, `revokeInvite`), SQL in `repository.ts` (anon-session claim and redeem+merge are single statements), wiring in `runtime.ts`, the per-request gate in `gate.ts` (`getAppAccess()`, used by the app layout and by every app page, because Next renders a page even when the layout shows the closed screen). Signed cookies `ts_invite` / `ts_anon` via `src/server/signed-cookie.ts` (`COOKIE_SECRET`). Invite link: `GET /{locale}/invite/{code}`; links that do not open go to `/{locale}/invite` (closed screen, 200). Operator CLI: `pnpm admin:invites create --emails a@x,b@y | revoke --code … | list` (prints links, never emails; uses `getDb()`, so stop `pnpm dev` first when on local PGlite). `POST /api/test/invites` exists only in stub mode (e2e). The local PGlite instance is shared through `globalThis` (route handlers and pages load separate module copies).
- Quality gates: `tests/e2e/a11y.spec.ts` (axe, WCAG 2.2 A/AA, both themes, before and after consent); CI job `lighthouse` runs `pnpm lhci` (`lighthouserc.json`, median of 3 mobile runs, all categories ≥ 0.9) with no PostHog key.

## Conventions

- **Brand:** the literal brand name lives only in `src/config/brand.ts`. UI text uses the `{brand}` placeholder. `tests/unit/brand-guard.test.ts` fails if it appears elsewhere in `src/**/*.ts(x)`.
- **Text:** only in `messages/en.json` and `messages/it.json`; a parity test enforces identical keys.
- **Env:** read only through `src/env/server.ts` (`serverEnv`, starts with `import "server-only"`, never import it from client components) and `src/env/public.ts` (`publicEnv`, client-safe, `NEXT_PUBLIC_*` only). `src/env/schema.ts` holds the pure Zod parsing and `EnvError`; `next.config.ts` uses it to validate at build. A secret becomes production-required (the `PRODUCTION_REQUIRED` list in `schema.ts`, enforced when `VERCEL_ENV=production`) only when the feature that uses it ships. Local dev needs `.env.local` copied from `.env.example`; tests get `NEXT_PUBLIC_SITE_URL` from the vitest/playwright config.
- **Protected file:** `eslint.config.mjs` is guarded by a local safety hook. Agents must not edit it or work around the hook; the founder decides if it changes.
- Prettier formats everything except `docs/`; run `pnpm format` before committing.

## Commands

- `pnpm dev` — dev server (needs `.env.local`)
- `pnpm check` — lint + format check + typecheck + unit tests (run before every commit)
- `pnpm test` / `pnpm test:e2e` — Vitest / Playwright
- `pnpm build` — production build (validates env)
