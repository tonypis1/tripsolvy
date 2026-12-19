# TripSolvy — Delivery Plan (roadmap)

> Status: **APPROVED by founder on 2026-12-02.**
> Implements: [`PRODUCT_SPEC.md`](PRODUCT_SPEC.md) + [`ARCHITECTURE.md`](ARCHITECTURE.md). Decisions: [`DECISIONS.md`](DECISIONS.md). Italian: [`PLAN.it.md`](PLAN.it.md).
>
> **How planning works:** this file is the phase roadmap. Each phase gets its own detailed, test-first implementation plan in `docs/superpowers/plans/`, written at the **start** of that phase (so library versions, prices and earlier-phase learnings are current). Phase 0's detailed plan is ready: [`2026-12-02-phase-0-foundations.md`](superpowers/plans/2026-12-02-phase-0-foundations.md).

## Working rules (every phase)
- One branch + git worktree per task group; Conventional Commits; PR with clear description; Vercel preview per PR.
- **Founder approves every PR before merge (D8).** Claude never merges, never deploys to production, never spends money, never runs destructive operations without explicit OK.
- TDD for every feature and bugfix; code review at the end of each block; verification before calling anything done.
- "Done" = PRODUCT_SPEC §16.
- **Check-in at the end of each phase (D11):** what was done, how to try it (preview link), recurring costs, next steps, open questions.

---

## Phase 0 — Foundations
**Goal:** an empty-but-production-grade Next.js app, deployed to a Vercel preview, with CI green.

| # | Task | Deliverable |
|---|---|---|
| 0.1 | Repository init, docs committed, `.gitignore`/`.gitattributes` | Repo on GitHub with docs; secrets impossible to commit by accident |
| 0.2 | Next.js + TypeScript strict + Tailwind scaffold (pnpm) | App runs locally |
| 0.3 | Quality tooling: ESLint, Prettier, typecheck, Vitest, Playwright | `pnpm check` runs everything |
| 0.4 | Brand config in one file + lint rule enforcing it | Renaming the brand = editing one file |
| 0.5 | i18n skeleton EN/IT with locale routing | `/en` and `/it` work; message files can't drift apart |
| 0.6 | Typed environment variables + `.env.example` | Missing config fails loudly at build |
| 0.7 | Health endpoint | `/api/health` for preview checks |
| 0.8 | GitHub Actions CI | Lint, types, tests, build, E2E on every PR |
| 0.9 | Vercel project (EU region) + previews | Preview URL per PR |
| 0.10 | `CLAUDE.md`, `README.md`, PR template | Any new session starts with the right context |

**Founder actions:** confirm GitHub permissions, connect repo to Vercel (guided), enable GitHub push protection (guided).
**Recurring cost:** €0.

## Phase 1 — Public website (goes live, D15)
Design: [`2026-12-03-phase-1-public-site-design.md`](superpowers/specs/2026-12-03-phase-1-public-site-design.md) · Detailed plan: [`2026-12-04-phase-1-public-site.md`](superpowers/plans/2026-12-04-phase-1-public-site.md) (4 blocks, 15 tasks).
**Goal:** public landing on `tripsolvy.com` with a working double opt-in waitlist, EN/IT, Lighthouse mobile ≥ 90.
**Status (2026-12-07):** Blocks A–D merged (shell, landing, pricing, FAQ, waitlist, consent + PostHog, legal pages, accessibility and Lighthouse CI, go-live guides) on `tripsolvy.vercel.app`, unannounced. The lawyer approved the legal texts without changes (D35). Vercel Pro is deferred and go-live happens on Hobby (D36). **Go-live is pending founder steps:** domain + DNS, verified Resend domain, PostHog key and DPAs, then a production smoke test. Follow [`guides/go-live-checklist.it.md`](guides/go-live-checklist.it.md).

| # | Task |
|---|---|
| 1.1 | Brand direction: 3 visual directions (type, colour, tone, logo sketch), founder picks one (D10) → design tokens + dark mode |
| 1.2 | Layout shell: header, footer, language switcher, accessible base components |
| 1.3 | Landing page (hero, Now/Check/Vote, other 3 services "coming", how it works, pricing teaser, FAQ teaser, CTA) |
| 1.4 | Pricing page (Trip Pass, Check Pack, Annual; Group Pass "with Vote") and FAQ page |
| 1.5 | Database foundation: Neon (EU) + Drizzle + migrations + branch-per-PR |
| 1.6 | Waitlist with double opt-in (Resend, verified sending domain, token expiry, rate limit, unsubscribe) |
| 1.7 | Legal pages drafts (privacy, terms, cookies) with founder as natural-person controller — **for lawyer review** |
| 1.8 | Cookie consent + PostHog EU loaded only after consent; Sentry |
| 1.9 | Technical SEO: metadata, `hreflang`, sitemap, robots, Open Graph images |
| 1.10 | Performance & accessibility pass (Lighthouse ≥ 90 mobile, WCAG 2.2 AA checks) |
| 1.11 | Go-live: domain + DNS (guided), production env vars, smoke test; Vercel Pro deferred to the first paying customer (D36) |

**Founder actions:** buy `tripsolvy.com`/`.app`; DNS records (guided); Resend domain; lawyer review of legal texts; upgrade Vercel to Pro at the first paying customer or at any Vercel notice (D36).
**Recurring cost:** domains only for now (Vercel Hobby, D36); ≈ €20/month once on Vercel Pro.

## Phase 2 — MVP closed beta (D14)
Design: [`2026-12-08-phase-2-closed-beta-design.md`](superpowers/specs/2026-12-08-phase-2-closed-beta-design.md) (approved, D38) · Detailed plan: [`2026-12-08-phase-2-closed-beta.md`](superpowers/plans/2026-12-08-phase-2-closed-beta.md) (5 blocks, 25 tasks; approved, D39).
**Goal:** ~50 invited users can use Check and Now, see history and savings, install the PWA, and go through a test-mode checkout.
**Status (2026-12-18):** all five blocks built; Blocks A–E merged and the app is on in production (`BETA_APP_ENABLED=true`, migrations 0000–0007 applied). The lawyer approved the beta legal texts (D44); the beta ends on 31 January 2027. Places come from OpenStreetMap, not Google (D41, D42); both models are Claude Haiku 5.5 (D40, D43). Task 25 adds the invite sender (`pnpm admin:send-invites`), the one-off waitlist notice (`pnpm admin:send-notice`, D45, migration 0008) and the launch runbook [`guides/beta-launch.it.md`](guides/beta-launch.it.md). **Still to do:** fill the waitlist with ~50 confirmed people (2 today), apply migration 0008, send the notice to the whole confirmed waitlist after the founder's OK on the count, then the invites after the OK on the list (same day), watch the first 48 h; optional `SENTRY_DSN` in production.

| # | Task |
|---|---|
| 2.1 | Data model & migrations (users, trips, requests, entitlements, purchases, invites, budget_state, …) |
| 2.2 | Auth (Clerk) + invite-code gating + anonymous first-use session (D9b) |
| 2.3 | Quota & entitlements engine (anon → free → pass → pack; Trip Pass city binding; fair use) + rate limiting (Upstash) |
| 2.4 | Budget ceiling & cost metering (D16) + founder alert emails + provider-side caps |
| 2.5 | AI layer: SDK wrapper, versioned prompts, structured outputs + Zod, injection guards, refusal fallback, cost logging |
| 2.6 | Check reference-price dataset for the 5 cities (sources + dates, founder review — D19) |
| 2.7 | Check end-to-end: camera/upload, client resize, API, verdict card, beta tiers, credit refund rules |
| 2.8 | Eval harness (≈30 photos + 30 Now scenarios) → Opus 5.5 vs Haiku 5.5 report for founder (D20) |
| 2.9 | Places provider (Google, field masks, no content caching) + weather provider + walking-time estimate |
| 2.10 | Now end-to-end: inputs, candidate filtering, AI ranking, ID validation, plan B, spins, "Go" |
| 2.11 | Stripe (test mode): products, checkout, webhooks + idempotency, Trip Pass activation at first use, Check Pack, Annual + portal, refund/dispute revocation, "beta — no real charge" labelling |
| 2.12 | History, trips, savings counters + "how we calculate this" |
| 2.13 | Share cards (public `noindex` page + OG image) |
| 2.14 | PWA (manifest, icons, service worker, offline state) |
| 2.15 | Transactional emails (welcome, receipt, pass expiring) |
| 2.16 | Privacy features: location explainer, photo opt-in, history/account deletion, data export |
| 2.17 | Analytics events (PRODUCT_SPEC §15) |
| 2.18 | Beta launch: invites sent from waitlist, monitoring, feedback channel |

**Founder actions:** Google Cloud account + billing + API key (guided); Anthropic & Google spend caps; Stripe test products review; review reference prices; choose AI model after eval; send/approve beta invites. Start the legal entity in parallel (D7).
**Recurring cost:** ≈ €20 fixed + usage capped at €150/month (D16).

## Phase 3 — Next services
Vote (with Group Pass), Plan, Local, Escape — order decided with the founder from beta data. Each gets brainstorming → spec → plan.

## Phase 4 — Live launch
Live Stripe mode (after legal entity + Stripe Tax evaluation), monitoring and alerts on errors and costs, database backups, launch checklist (security, privacy, WCAG 2.2 AA, performance), founder operations guide.

## Phase 5 — Native apps (if decided)
Check current App Store / Google Play payment rules (EU & US), then Expo or wrapper; developer accounts opened by the founder with step-by-step guidance.
