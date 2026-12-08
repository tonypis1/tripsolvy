# Phase 2 — MVP closed beta: design

> Status: **APPROVED by founder on 2026-12-08 (D38).**
> Builds on: [`PRODUCT_SPEC.md`](../../PRODUCT_SPEC.md) (§3–§16, §18), [`ARCHITECTURE.md`](../../ARCHITECTURE.md), [`PLAN.md`](../../PLAN.md) Phase 2, decisions D5–D9, D14, D16–D20, D34–D36 in [`DECISIONS.md`](../../DECISIONS.md). Italian: [`…-design.it.md`](2026-12-08-phase-2-closed-beta-design.it.md).
> The product spec and architecture were approved on 2026-12-02 and stay the reference for **what** each feature does. This document fixes **how Phase 2 is delivered**: scope, order, release, what changed since December 2, and what is left to the builder.
> Items marked **[Claude's call]** are proposals the founder can override before approval.

---

## 1. Intent

Turn the public site into a working app for a **closed, free, invite-only beta** of about 50 people picked from the waitlist (D14). They use **Now** and **Check** for real on their city breaks. The paywall and Stripe Checkout run in **test mode**, labelled "beta — no real charge", so we can measure how many would buy.

The founder's goal is **paying users** (D1). This phase is the step before them: it proves people want the answers, and how many reach the paywall and "buy". Real payments start after the legal entity exists (D7) and the founder says go (Phase 4).

**Success for this phase:**
- about 50 invited people can sign up, use Now and Check, see history and savings, install the PWA, and go through a test checkout, in EN and IT;
- the AI never invents a place;
- monthly AI + API spend stays under the €150 ceiling (D6, D16);
- the founder gets a quality/cost report to choose the AI model (D20) and real beta numbers (requests, paywall views, test purchases).

## 2. Goals, non-goals, anti-goals

**Goals:** everything in PLAN.md Phase 2 (tasks 2.1–2.18), as specified in PRODUCT_SPEC §6–§15:
- **Accounts and access:** Clerk sign-up/login, single-use invite codes from the waitlist, and one anonymous first use (D9b).
- **Usage rules:** quota and entitlements (anonymous → free 3+3 → Trip Pass / Check Pack / Annual), rate limits, and the stepped budget ceiling with founder alerts (D16).
- **Check:** photo → verdict card, backed by a curated reference-price dataset for the 5 cities (D19).
- **Now:** one proposal + plan B + up to 3 spins, chosen only from real Google Places candidates open for at least 45 more minutes.
- **Payments in test mode:** Stripe products, checkout, webhooks with idempotency, Trip Pass activated at first use, customer portal, and revocation on refund or dispute.
- **History and sharing:** history per trip, honest "minutes / € saved" with "how we calculate this", and share cards (public `noindex` page).
- **App and emails:** installable PWA with an offline state; transactional emails (welcome, receipt, pass expiring).
- **Privacy features:** location explainer, per-photo opt-in, history and account deletion, data export.
- **Measurement:** analytics events (§15) after consent; the eval harness and model report (D20).
- **Legal:** updated legal texts for the beta, reviewed by the lawyer before the first invite (§6).
- **Launch:** invites sent, monitoring, a feedback channel.

**Non-goals:**
- Live payments, Stripe Tax and VAT handling (after D7).
- Vote, Plan, Local, Escape (Phase 3); Group Pass (D17).
- Native apps; push notifications.
- City SEO pages; affiliate links.
- Languages beyond EN/IT.
- An admin panel (a documented CLI script instead, spec §9.4).
- Vercel Pro (D36: the beta is free and non-commercial, so it runs on Hobby).

**Anti-goals (spec §3.3, restated because they bind every task):**
- **Places:** a recommended place that is invented, closed, or not in the candidate list.
- **Check:** an estimate shown as a certainty; a business named or accused without data.
- **Savings and pressure:** savings without a stated basis; streaks, guilt, hidden renewals.
- **Prompt injection:** text in a photo changing AI behaviour.
- **Privacy:** location or photos kept without explicit consent.
- **Money:** spend above the ceiling because a guard failed open; a real charge from a beta user.

## 3. Constraints

- **Stack as built** in Phases 0–1:
  - Next.js 16, next-intl, Tailwind 4, Zod 4, Drizzle + Neon (PGlite locally), Upstash, Resend, PostHog EU behind consent.
  - Vitest, Playwright, axe and Lighthouse in CI; pnpm 12 with the minimum release age; Node 26; Vercel `fra1`.
  - `eslint.config.mjs` is protected and is never edited.
- **Project conventions (CLAUDE.md):**
  - the brand name lives only in `src/config/brand.ts`, and UI text only in `messages/{en,it}.json`;
  - env is read only via `src/env/server.ts` / `public.ts`;
  - errors are logged only through `src/server/log.ts`;
  - a secret becomes production-required only when its feature ships.
- **New services from ARCHITECTURE §2:** Clerk, Stripe (test), Anthropic SDK, Google Places API (New), MET Norway weather, Serwist, Sentry.
  - Pin each to the newest version allowed by the release-age policy.
  - Re-check every **(verify)** item against official docs at implementation time (ARCHITECTURE §12).
- **Vercel Hobby (D36):**
  - one function region, daily cron only, included-usage caps;
  - check the current function duration limit against the slowest AI call (Check with vision) before Block B.
- **Budget:** at most €150/month for AI + Places + weather (D6), enforced in code (D16) and backed by provider-side caps that the founder sets.
- **Founder actions needed** (guides by Claude, in plain Italian):
  - a Clerk app;
  - an Anthropic API key with a spend limit;
  - a Google Cloud project with billing, a Places API key and a budget alert;
  - Stripe test products;
  - review of the reference prices;
  - the model choice after the eval;
  - the lawyer review of the updated texts;
  - picking and sending the beta invites.

## 4. Approaches considered

**Payments in the beta**

| | Approach | Trade-off | Outcome |
|---|---|---|---|
| **A** | Free beta, Stripe in test mode only; company set up in parallel | Build and learn now; no money yet | **Chosen by the founder (2026-12-08)** |
| B | Real payments already in the beta | Needs the legal entity, VAT and a second legal review first; money sooner, slower start | Rejected |

**Release**

| | Approach | Trade-off | Outcome |
|---|---|---|---|
| **1** | Build all of Phase 2, then open to ~50 people at once | Simplest to run; the first real feedback comes only at the end | **Chosen by the founder (2026-12-08)** |
| 2 | Two waves: ~10–15 people with Check + Now, then everyone with the rest | Earlier feedback; two invite rounds, sparser first version | Rejected |
| 3 | One service at a time (Check first, then Now) | Fastest feedback; the core "one answer" service comes late | Rejected |

## 5. Delivery: five blocks, one release [Claude's call]

Like Phase 1, the work ships as **five PRs (blocks)**. The founder approves each PR. Each block is reviewed on its Vercel preview, behind invite gating. **No beta user gets in until Block E.** The order follows dependencies: Check comes before Now because it needs no Google account, which gives the founder time to set Google up.

| Block | Contents (PLAN tasks) | Founder actions during the block |
|---|---|---|
| **A — Foundations** | 2.1 data model & migrations · 2.2 Clerk auth + invite gating + anonymous first use · 2.3 quota, entitlements, rate limits · 2.4 budget ceiling, cost metering, founder alert emails | Create the Clerk app (guide) |
| **B — AI layer + Check** | 2.5 AI layer (SDK wrapper, versioned prompts, structured output + Zod, injection guards, refusal fallback, cost logging) · 2.6 reference-price dataset for the 5 cities · 2.7 Check end-to-end · 2.8 eval harness, Check half | Anthropic key + spend limit; review the reference prices; start the Google Cloud setup |
| **C — Now** | 2.9 Places + weather + walking time · 2.10 Now end-to-end · 2.8 eval harness, Now half → model report (D20) | Google key + budget alert; choose the AI model |
| **D — Money and memory** | 2.11 Stripe test mode · 2.12 history, trips, savings + "how we calculate this" · 2.13 share cards | Review the Stripe test products |
| **E — Beta-ready** | 2.14 PWA · 2.15 transactional emails · 2.16 privacy features · 2.17 analytics events · updated legal texts (§6) · 2.18 beta launch (invites, monitoring, feedback channel) | Lawyer review; pick and send the invites |

Each block ends with "done" per PRODUCT_SPEC §16: tests green, types and lint clean, responsive, WCAG 2.2 AA, EN + IT, docs updated, preview checked.

## 6. Legal and privacy for the beta [Claude's call on the process]

The beta processes data the approved texts do not cover yet:
- accounts (Clerk);
- photos sent to the AI provider (Anthropic);
- in-request location and place searches (Google);
- test checkouts (Stripe);
- request history;
- shared verdict pages;
- error monitoring (Sentry).

So in Block E:
- **Privacy notice and cookie policy** are extended: new purposes, providers, retention (spec §14), transfers. The Anthropic data-location and Clerk EU findings (ARCHITECTURE §12 items 5–6) are written in plainly.
- **Terms of use** get a beta section: free access, test payments only, estimates not certainties, fair use.
- **The process is the same as Phase 1:**
  1. Claude prepares a review pack (texts + questions);
  2. the founder sends it to the lawyer;
  3. corrections are applied;
  4. `reviewedByLawyer` goes back to `false` while the changed texts are in review, and back to `true` on approval.
- **No invite goes out before the lawyer's OK.**
- The waitlist consent text does not change, so `CONSENT_TEXT_VERSION` stays as is. The beta invite email is a transactional message about the beta that people signed up for, but the lawyer confirms this.

## 7. App look [Claude's call]

The app uses the **Notturno** brand system already built (D28): tokens, type, components. The home is the three-button layout in PRODUCT_SPEC §6. Vote shows "coming soon — join the list".

The founder sees each screen on the block preview before approving the PR. Mockups come only if a screen raises a real choice, for example the verdict card or the Now card layout. A design consultation is not planned.

## 8. Decided details carried from the approved spec (not reopened)

- **Free plan:** 3 Now + 3 Check per person, lifetime. The first use works without an account and counts toward them (during the beta, only from an invite link: §9).
- **Products:** Trip Pass €4.99 / 72 h in one city, counting from first use. Check Pack €2.99 / 5 scans. Annual €39. All in test mode.
- **Now rules:**
  - candidates only from Places, open now and for at least 45 more minutes;
  - the AI ranks among ≤ 12 candidates, and the server rejects unknown IDs;
  - up to 3 spins per request without a new AI call.
- **Check rules:**
  - full support for menus, receipts and taxi quotes; other types are labelled beta, with confidence capped at "low";
  - unsupported or unreadable photo → no credit used;
  - the photo is discarded after the verdict unless the user opts in;
  - savings are computed by server code, never by the AI.
- **Budget ceiling (D16):** alerts at 50% and 80%; at 100% free and anonymous requests pause; at 120% everything pauses, and no credit is consumed.
- **Model (D20):** start on Opus 5.5; the eval decides. The model ID is configuration.

## 9. Beta rules settled after the builder review (2026-12-08)

**Decided by the founder:**
- **Test purchases unlock the product, with limits.**
  - A Stripe test checkout activates the real entitlement, so we see how a pass is used.
  - Limits: one active Trip Pass at a time; at most 3 test purchases per user over the beta; fair-use caps below.
  - Test entitlements are marked as test (`livemode = false`), expire at the end of the beta, and never carry into live mode.
- **The anonymous first use is invite-only during the beta.**
  - The D9b "use once without an account" works only for someone who arrives from an invite link (signed cookie set by the link).
  - Any other visitor sees the public site and the waitlist, as today. Open anonymous use comes with the public launch.

**[Claude's call] (the founder can override):**
- **City for Check:**
  - Check uses the city of the active trip.
  - A trip starts when the user picks the city on first use: one of the 5 launch cities or "other". The field is pre-filled from location only if the user consented.
  - "Other" caps confidence at "low" (spec §9.3).
  - The Trip Pass binds to the trip city.
- **Invites and Clerk:**
  - Each invite is a single-use code tied to one waitlist row, sent as a link.
  - The code is redeemed by the app right after Clerk sign-up. It is not bound to the email, because a Google sign-in may use a different address.
  - An account without a redeemed code sees a "beta is closed — join the waitlist" screen and cannot make requests.
  - Codes can be revoked, and redemption attempts are rate-limited.
- **Fair use and rate limits for the beta** (config values, tuned from real data):
  - Trip Pass: up to 40 requests per pass.
  - Annual: up to 60 requests per month during the beta.
  - Check Pack: its 5 scans.
  - Per user: at most 10 requests per 10 minutes.
  - Anonymous (invite link): the per-IP limit from D9b.
  - Rough worst case: 50 users × 40 requests × about $0.03 ≈ $60, inside the ceiling.
- **Budget ceiling:**
  - Stays at €150 (D16), stored as `budget_state.ceiling_eur`.
  - It changes only on a founder decision, applied by Claude through a documented CLI script, and recorded in DECISIONS.
  - If the 50% alert arrives early on Opus 5.5, the fallback is switching the model ID after the eval (D20), not raising the ceiling.
- **"Pass expiring" email:** Hobby has only a daily cron, so the email is sent with Resend scheduled sending at activation time.
- **Google Places EEA terms:** verified before Block C starts; if they block the plan, Claude stops and reports to the founder.

## 10. Left to the builder

- Exact schema columns and indexes beyond ARCHITECTURE §4; migration split per block.
- Prompt wording, few-shot examples, eval grading rubric and the 30 + 30 eval cases (photos the founder or Claude provides, with expected verdicts).
- **Opt-in photo storage:** Vercel Blob or an EU S3-compatible bucket, whichever offers EU residency (ARCHITECTURE §4).
- Error and loading states, and screen-level layout within the Notturno system.
- **Sentry:** what counts as "strictly necessary" error capture without PII. Settled in the legal pack.
- Adding Sonnet 5.5 as a third column in the model eval, if cheap to run **[Claude's call]**.
