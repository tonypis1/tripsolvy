# TripSolvy — Architecture (Phase 0–2)

> Status: **APPROVED by founder on 2026-12-02.**
> Product scope: [`PRODUCT_SPEC.md`](PRODUCT_SPEC.md). Decisions: [`DECISIONS.md`](DECISIONS.md).
> Versions, prices and terms below were checked on **2026-12-02** where a source is cited; everything marked **(verify)** must be re-checked against official docs at implementation time.

---

## 1. Shape of the system (approach A — D13)

One **Next.js (App Router) + TypeScript** application, deployed on **Vercel**, containing the public site, the app, the API routes and the server-side AI logic. Internal modules keep boundaries clean so parts can be extracted later (e.g. for an Expo app).

```
 Browser / PWA
     │  HTTPS
     ▼
 ┌──────────────────────── Next.js on Vercel (EU region) ────────────────────────┐
 │  app/[locale]/(marketing)  public site, SEO, waitlist                          │
 │  app/[locale]/(app)        Now, Check, history, account (auth required*)        │
 │  app/api/*                 route handlers: check, now, stripe webhook, ...      │
 │                                                                                 │
 │  src/server/                                                                    │
 │    ai/          provider abstraction → Anthropic SDK; prompts/ (versioned);     │
 │                 schemas/ (Zod); injection guards; cost metering                 │
 │    places/      provider abstraction → Google Places API (New)                  │
 │    weather/     provider abstraction → MET Norway (verify) / fallback           │
 │    pricing-ref/ curated per-city reference prices (versioned JSON in repo)      │
 │    billing/     Stripe checkout, webhooks, entitlements                         │
 │    quota/       credits, fair use, rate limits                                  │
 │    db/          Drizzle schema + migrations                                     │
 │  src/config/brand.ts   single source for brand name, domains, colours          │
 └────────────────────────────────────────────────────────────────────────────────┘
     │            │             │            │           │          │
  Neon PG      Clerk        Stripe       Resend      PostHog     Sentry
  (EU)         (auth)       (payments)   (email)     (EU, after  (errors)
                                                     consent)
     │
  Anthropic API (Claude) · Google Places API · Weather API
```
\* except the first anonymous use (D9b).

## 2. Stack choices (with reasons)

| Area | Choice | Why | Alternatives rejected |
|---|---|---|---|
| Framework | **Next.js App Router, TypeScript strict** | SSR/SSG for SEO, API routes in the same app, best Vercel support | Remix/SvelteKit: smaller ecosystem for this stack |
| UI | **Tailwind CSS + shadcn/ui (Radix primitives)** | Accessible primitives (keyboard, ARIA) out of the box; components live in our repo | MUI/Chakra: heavier, harder to make distinctive |
| i18n | **next-intl** | App Router native, typed messages, locale routing `/en`, `/it` | i18next: more glue code |
| Hosting | **Vercel**, functions in an EU region (e.g. `fra1`) | PR previews automatic; founder already has account | — |
| Database | **Neon Postgres, EU region (Frankfurt)** | Serverless, branch-per-PR previews, founder has account | Supabase: overlaps with Clerk/Resend |
| ORM | **Drizzle ORM + drizzle-kit migrations** | Lightweight, SQL-first versioned migrations, works with Neon serverless driver | Prisma: heavier runtime, slower cold starts on serverless (verify current state) |
| Auth | **Clerk** | Founder has account; hosted UI, social login, session handling | Auth.js: more code to own |
| Payments | **Stripe Checkout + Billing + Customer Portal**, signed webhooks | Card/Apple Pay/Google Pay, receipts, subscription self-service | — |
| Email | **Resend** (+ React Email templates) | Founder has account; simple API | — |
| Analytics & flags | **PostHog EU Cloud**, loaded only after consent | Product analytics + feature flags in one tool | — |
| Errors | **Sentry** (free developer tier, verify) | Next.js integration, source maps | — |
| AI | **Anthropic API via official `@anthropic-ai/sdk`**, behind `src/server/ai` | Kickoff requirement; vision + structured outputs | — |
| Places | **Google Places API (New)** behind `src/server/places` (D5) | Best hours coverage in Europe | Foursquare, OSM/Overture (kept as future fallback/candidate pool) |
| Weather | **MET Norway Locationforecast** (free, attribution, identifying User-Agent — verify terms) | Free for commercial use; global coverage | Open-Meteo free tier is non-commercial (verify); paid plans later if needed |
| Rate limiting | **Upstash Redis** via Vercel Marketplace (free tier, verify) | Sliding-window limits at the edge of each API route | Postgres counters: OK for credits, too slow/contended for per-second limits |
| PWA | **Serwist** (service worker) + web manifest | Maintained successor of next-pwa (verify) | — |
| Tests | **Vitest** (unit/integration), **Playwright** (E2E), **MSW** for API mocks | Fast, TypeScript-native | Jest: slower, more config |
| Lint/format | **ESLint (next config) + Prettier**, `tsc --noEmit` in CI | Standard | Biome: fine, but less Next-specific linting |
| Package manager | **pnpm** | Fast, strict | npm/yarn |
| CI | **GitHub Actions**: lint, typecheck, unit, build, E2E on preview | Kickoff requirement | — |

All library versions are pinned at implementation time to the latest stable release, checked on the official site/npm that day.

## 3. Environments

| Env | App | Database | Stripe | Keys |
|---|---|---|---|---|
| **Development** | `localhost` | Neon branch `dev` | test mode | `.env.local` (git-ignored) |
| **Preview** | Vercel preview per PR | Neon branch per PR (Neon ↔ Vercel integration) | test mode | Vercel "Preview" env vars |
| **Production** | `tripsolvy.com` (from Phase 1 — D15) | Neon `main` | test mode until D7 resolved, then live | Vercel "Production" env vars |

- `.env.example` documents every variable; secrets are entered by the founder only.
- **Vercel plan:** the free Hobby plan is for personal, non-commercial use (verify). Per D15 the project moves to **Vercel Pro (~$20/month per member, confirm price at the time)** when the Phase 1 site goes public; Hobby is fine for private previews before that.
- **Production starts in Phase 1** (D15): `tripsolvy.com` (founder buys the domain; DNS guide by Claude) serves the public site; app routes stay behind invite gating until Phase 2 beta (D14).

## 4. Data model (first cut)

```
users            id, clerk_user_id, locale, created_at, deleted_at
anon_sessions    id (signed cookie), invite_id, used_at, merged_into_user_id, created_at   -- no IP stored
trips            id, user_id, city_code, started_at            -- groups history per city
requests         id, user_id|anon_id, trip_id, kind(now|check), city_code,
                 input_summary(jsonb, no precise location), result(jsonb),
                 status, prompt_version, model, tokens_in, tokens_out,
                 ai_cost_eur, places_cost_eur, latency_ms, created_at
photos           id, request_id, storage_key, created_at        -- only if user opted in
entitlements     id, user_id, kind(free|trip_pass|check_pack|annual),
                 credits_now, credits_check, starts_at, expires_at,
                 activated_at, stripe_ref
purchases        id, user_id, stripe_session_id, product, amount_eur,
                 vat_eur, status, created_at
stripe_events    id (Stripe event id, unique), type, processed_at   -- idempotency
savings          id, user_id, request_id, minutes, euros, basis
waitlist         id, email, locale, confirmed_at, token_hash, created_at
invites          id, code_hash, waitlist_id, redeemed_by_user_id, redeemed_at   -- beta gating (D14)
shared_verdicts  id, request_id, user_id, payload(jsonb subset), created_at, deleted_at
budget_state     month, spent_eur, ceiling_eur, level(ok|warn50|warn80|free_paused|all_paused)
```
- Precise coordinates are never persisted (privacy, and Google terms).
- Opt-in photo storage: **Vercel Blob** or S3-compatible EU bucket (decide at Phase 2; verify EU region availability).

## 5. Key flows

### 5.1 Check
1. Client resizes the photo (max ~1600 px long edge, JPEG ~0.8) → stays under Vercel's request body limit (~4.5 MB, verify) and cuts AI token cost.
2. `POST /api/check` → auth/anon check → quota reservation → rate limit.
3. Server builds the request: system prompt (versioned file) + city reference prices (JSON) + image + user context line. Image text is wrapped and declared as **untrusted data**.
4. Claude returns **structured output** validated by a Zod schema (`verdict`, `confidence`, `items[]`, `typical_range`, `hidden_costs[]`, `instead`, `scams[]`, `unsupported_reason?`).
5. Server post-validates (e.g. confidence capped outside launch cities; "unsupported/unreadable" → credit refunded).
6. Photo buffer discarded unless opt-in; result + cost logged; savings computed by server code (never by the AI).

### 5.2 Now
1. `POST /api/now` with coarse inputs + current coordinates (in memory only).
2. **Places:** Nearby/Text Search with a **field mask** limited to what we need (id, name, location, open-now/opening hours, price level, types, rating). Filter in code: open now + ≥ 45 min, radius by energy/mode, intent types.
3. **Weather:** cached per ~1 km grid cell for 30 min (allowed by provider; verify).
4. Walking minutes: straight-line distance × street factor (≈1.3) / walking speed by mode (verify accuracy; a routing API is a later upgrade).
5. Claude receives ≤ 12 candidates (IDs + facts) and must return `{primary_id, plan_b_id, spins[], reasons}` as structured output. Server rejects any ID not in the candidate list.
6. Spins are served from the same ranked list (no new AI call).

### 5.3 Payments
1. `POST /api/billing/checkout` creates a Stripe Checkout Session (product, user id in metadata, withdrawal-waiver consent recorded).
2. **Webhook** `/api/stripe/webhook`: signature verified, event id stored for idempotency, entitlement created/extended. The UI never grants entitlements by itself.
3. Customer Portal for the annual subscription.
3b. `charge.refunded` / `charge.dispute.created` → entitlement revoked. Manual credit grants via a documented CLI script (`pnpm admin:credits`), no admin UI in MVP.
4. **Stripe Tax** to compute EU VAT per country (fee per transaction, verify) — evaluate before live mode; requires the legal entity (D7).

## 6. Google Places — what the terms allow (checked 2026-12-02)
- **Place IDs** may be stored indefinitely. **Lat/lng** may be cached up to 30 days. **Names, hours, ratings, reviews, photos:** no caching exception → fetched live per request, never stored. Attribution rules apply when showing Google content. Source: [Places API policies](https://developers.google.com/maps/documentation/places/web-service/policies).
- **EEA-specific terms exist** for customers billing in the EEA ([EEA terms](https://cloud.google.com/terms/maps-platform/eea)) — could not be read automatically; **must be reviewed before Phase 2** (could relax or change caching).
- Consequences for design:
  - History stores place ID + our own text (reason, minutes), and re-fetches the name when displayed (or shows our own summary).
  - **Programmatic SEO pages cannot be built from Google content**; they will use our own curated/AI-written content and open data.
- **Pricing (USD per 1,000, first tier; monthly free calls):** Text Search Pro $32 (5,000 free), Nearby Search Pro $32 (5,000 free), Place Details Pro $17 (5,000 free), Place Details Enterprise $20 (1,000 free). Opening-hours fields may push a call into a higher SKU — **verify which SKU our field mask triggers**. Source: [pricing](https://developers.google.com/maps/billing-and-pricing/pricing).
- Estimated Places cost per Now request beyond free tier: **≈ $0.03–0.04** (one search call). Google Cloud budget alerts set at the D6 threshold.

## 7. AI layer

- **SDK:** official `@anthropic-ai/sdk`, called only from server code. Never from the browser.
- **Model:** **Claude Haiku 5.5** (`claude-haiku-5-5`) for Check (vision), chosen after the 2026-12-09 eval (same 30/30 pass rate as Opus at about 1/30 of the cost); **Claude Haiku 5.5** for Now ranking too, chosen after the 2026-12-10 eval (146/150 vs Opus 148/150, both 30/30, at about 1/37 of the cost). Both with **adaptive thinking at `low` effort** for Now and `medium` for Check (tunable per route after an eval). Refusal fallback enabled (`fallbacks: "default"` server-side beta).
- **Cost per request (estimate, Opus 5.5 at $4/$20 per M tokens):** Check ≈ 2.5k input + 0.8k output ≈ **$0.026**; Now ≈ 3k input + 0.5k output ≈ **$0.022**. With prompt caching of the stable system prompt + reference data, input cost drops further.
- **Cheaper model option (D20):** Claude Haiku 5.5 ($0.10/$0.50 per M) would make each call cost well under $0.001, but may be less accurate at reading menus and judging traps. Decided after the eval described in "Model choice" below.
- **Prompts** live in `src/server/ai/prompts/<name>.v<N>.md`; the version is logged with every request.
- **Structured outputs** (`output_config.format` / `messages.parse`) + Zod validation; invalid output → one retry → friendly error with credit refund.
- **Prompt-injection defence:** image/user text is never concatenated into the system prompt; it is wrapped and labelled as untrusted data; the model has **no tools** in Check; outputs are schema-constrained; server-side checks (IDs, ranges) do the final say.
- **Data residency:** Anthropic processes requests in its infrastructure; check whether an EU inference-geography option is available for our account (`inference_geo`, verify) and document it in the privacy policy.
- **Cost metering & budget ceiling (D16):** `usage` tokens × price table → `requests.ai_cost_eur` (+ `places_cost_eur`). Each AI request adds its cost to `budget_state` in the same transaction that logs it, and the quota check reads `budget_state.level` before calling any paid API: 50%/80% → email to founder; 100% → free/anonymous requests refused before any paid call; 120% → all AI requests refused. Provider-side spend caps (Anthropic Console limit, Google Cloud budget alert) are set as a second safety net.
- **Model choice (D20):** start on Opus 5.5; an eval harness (≈30 real photos + 30 Now scenarios, graded against expected verdicts/constraints) runs on Opus 5.5 and Haiku 5.5 and produces a quality/cost table for the founder's decision. The model ID is a config value, not hard-coded.

## 8. Security & privacy
- Secrets only in env vars; `.env*` git-ignored; secret scanning (GitHub push protection) on — important because the repo is **public** (D4b).
- Webhook signature verification (Stripe, Clerk); idempotency table.
- Rate limits per IP and per user on every AI route; request size limits; image MIME/magic-byte checks.
- Security headers (CSP, HSTS, frame-ancestors), CSRF-safe route handlers.
- Location: browser permission prompt only after an in-app explainer; never stored.
- Cookie consent manager blocks PostHog/Sentry replay until consent (Sentry error capture without PII may run as "strictly necessary" — legal review).
- GDPR: deletion endpoint wipes user rows, opt-in photos and Clerk user; Stripe records retained for accounting.

## 9. Growth hooks prepared (not built in MVP)
- URL scheme `/{locale}/{city}/{situation}` reserved for SEO pages.
- Share cards (MVP): `shared_verdicts` row created only when the user taps Share (verdict subset, no photo/business/user data), served at `/{locale}/s/{id}` with `noindex` and an OG image from `next/og`; user can delete it.
- `affiliate_links` concept kept out of the ranking path by design: ranking code has no access to affiliate data.

## 10. Brand configuration
`src/config/brand.ts` exports name, legal name, domains, support email, colours and logo paths. No other file hard-codes "TripSolvy" (lint rule enforces it).

## 11. Recurring costs (pre-launch estimate)
| Service | Plan | €/month |
|---|---|---|
| Vercel | Hobby during private dev → **Pro when Phase 1 goes public** (D15) | 0 → ~19 |
| Neon | Free | 0 |
| Clerk | Free tier (verify limits) | 0 |
| Stripe | Pay per transaction (1.5% + €0.25 EEA standard cards) | 0 fixed |
| Resend | Free tier (verify) | 0 |
| PostHog | Free tier | 0 |
| Sentry | Developer free tier | 0 |
| Upstash | Free tier | 0 |
| Anthropic API | Usage | within €150 (D6) |
| Google Places | Usage, free monthly calls first | within €150 (D6) |
| Domains | ~€10–40/year each (founder buys) | ~3 |
| **Total fixed** | | **≈ €0 in development, ≈ €20 at launch + usage** |

## 12. Open technical items
None blocking approval. To verify at implementation time:
1. Google Maps Platform **EEA terms** (before Phase 2).
2. Which Places SKU our field mask triggers (cost).
3. Current Vercel Pro price (before Phase 1 public launch — founder OK already given, D15).
4. Weather provider terms (MET Norway).
5. Clerk EU data options, for the privacy policy.
6. Anthropic EU inference-geography availability, for the privacy policy.
