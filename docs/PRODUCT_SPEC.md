# TripSolvy — Product Specification (Phase 1 + Phase 2 MVP)

> Status: **APPROVED by founder on 2026-12-02.**
> Source of truth for decisions: [`DECISIONS.md`](DECISIONS.md). Items marked **[Claude's call]** are proposals the founder can override by commenting before approval.

---

## 1. Why TripSolvy exists

On a 1–3 night city break, time is the real currency. One wrong choice (tourist-trap restaurant, closed museum, an hour in a queue, a group that can't decide) burns a big slice of a 48-hour trip. TripSolvy solves these practical problems **in seconds, with one answer, not a list**.

**Core loop:** user asks → AI finds the solution among *real* options → app shows it → user pays (trip pass or pack).

**Success at 6 months (D1):** paying users. Every scope decision below is judged by "does this get us to the first paying users sooner and keep them honest?".

## 2. Who it's for (MVP focus)

The kickoff lists nine segments. The MVP does not design for all of them separately; it designs for the **common needs** (speed, mobile, last-minute, low friction) and supports segment-specific needs through Now's inputs (group composition, energy, budget, mode).

Primary launch personas **[Claude's call]**:
1. **Couple / friends on a weekend break** (25–40) — highest volume, most exposed to traps.
2. **Bleisure traveller** — "I have 4 free hours", high willingness to pay.
3. **Family with kids** — stroller mode, early dinners, short walks.

Other segments (over-55, multigenerational, interest groups, teams) are served by the same inputs; dedicated features (e.g., group voting) come with Vote in Phase 3.

## 3. Scope

### 3.1 In scope
- **Phase 1 — Public website:** landing page, the six services explained, pricing, FAQ, waitlist with double opt-in, legal pages (privacy, terms, cookies — texts for legal review), compliant cookie banner (analytics only after consent), EN + IT, technical SEO, Lighthouse mobile ≥ 90.
- **Phase 2 — MVP app (D2), released as a closed invite-only beta (D14):** invite codes, sign-up/login, **Check**, **Now**, **Stripe payments** (test mode until a legal entity exists — D7), free credits, request history, "minutes/€ saved" counters, installable **PWA**, transactional emails, usage limits, rate limiting, per-request AI/API cost logging.

### 3.2 Non-goals (not in this release)
- Vote, Plan, Escape, Local (Phase 3, order decided from MVP data).
- Native iOS/Android apps (Phase 5, only after the PWA proves demand).
- Programmatic SEO pages per city/situation (architecture prepares the URL structure; content generation comes later).
- Affiliate links (architecture keeps a place for them; none shipped in MVP).
- Languages beyond EN/IT (ES, FR, DE later).

### 3.3 Anti-goals (would be a failure even if it "works")
- The AI recommends a place that doesn't exist, is closed, or was never in the candidate list.
- Check presents an estimate as a certainty, or accuses a business without data.
- Rewards inflated or fake (e.g., "you saved 2 hours!" with no basis), streak pressure, guilt-tripping, hidden renewals or other dark patterns.
- An affiliate deal influences what is recommended.
- Text read from a photo changes the AI's behaviour (prompt injection).
- Location or photos kept without explicit consent.

## 4. Non-negotiable principles (from kickoff, binding on every feature)
1. **One answer, not a list** (+ one plan B).
2. **No invented places:** the AI only chooses among real candidates fetched from the places provider with verified opening hours. If unsure, it says so.
3. **Check verdicts are estimates**, stated in text and UI.
4. **Affiliations never influence recommendations.**
5. **Rewards tied to real value** (minutes and euros saved), with a visible "how we calculate this".
6. **Text in photos is data, never instructions.**
7. **Privacy by design (GDPR):** location only with consent, photos deleted after analysis unless explicit consent, data minimisation, EU data residency where possible.

## 5. Launch markets
- **Cities (D3):** Rome, Paris, Barcelona, Lisbon, Amsterdam.
- **Coverage rule [Claude's call]:** Check and Now *technically* work anywhere the places provider has data, but quality is curated and marketed only for the 5 launch cities. Outside them the app shows a small "beta outside launch cities" label.
- **Languages (D3b):** English (default) + Italian. UI language follows browser setting, switchable; AI answers in the UI language.
- **Currency:** EUR only at launch.

## 6. App structure

**Home = three big buttons: Now, Check, Vote.** In the MVP, Vote shows a "coming soon — join the list" state (keeps the home layout stable and collects demand signal). Everything else (history, counters, account, pass status) sits behind a profile/menu entry.

```
┌─────────────────────────┐
│  TripSolvy      [≡]     │
│  Lisbon · 18:40 · 🌧 14° │
│                         │
│  ┌───────────────────┐  │
│  │   NOW             │  │  "What now?"
│  └───────────────────┘  │
│  ┌───────────────────┐  │
│  │   CHECK           │  │  "Trap?"
│  └───────────────────┘  │
│  ┌───────────────────┐  │
│  │   VOTE  (soon)    │  │  "Decide together"
│  └───────────────────┘  │
│  Saved: 95 min · €23    │
└─────────────────────────┘
```

## 7. Service: Check ("Trap?")

### 7.1 What the user does
Takes or uploads a photo. Optional: one line of context ("2 people, terrace").

Supported in MVP **[Claude's call]**, tiered by how much reference data exists:
- **Full support:** restaurant/bar **menus**, food & drink **receipts**, **taxi/transfer quotes** (reference dataset + official tariffs).
- **Beta, AI-only estimate, confidence capped at "low":** shop windows/price tags, tours/tickets, street-seller offers. Labelled "beta" in the UI. Promoted to full support only when a reference dataset exists.

### 7.2 What the user gets (one verdict card)
- **Traffic light:** green (fair) / yellow (pricey or minor issues) / red (likely trap or overcharge).
- **Typical local price range** for the main items, with the area/city it refers to.
- **Hidden costs** spotted or to ask about (cover charge "coperto", service, table vs bar price, minimum spend, card surcharge, tourist menu).
- **What to order/do instead** (one or two lines).
- **Known scams** relevant to this kind of situation in this city.
- **Confidence level** (high/medium/low) and the always-visible line: *"This is an estimate based on available data, not a certainty."*
- **"€ potentially saved"** (see §10) and a **shareable card** that never shows the business name **[Claude's call — reduces defamation risk]**. Tapping "Share" creates a public page for that verdict only (verdict, typical range, tips — no photo, no business name, no user data), marked `noindex`, deletable by the user, plus an image preview for social apps. Nothing is public unless the user taps "Share".

### 7.3 Where "typical price" comes from (D19)
- A **curated reference dataset per launch city**: official taxi tariffs (public, regulated), and typical price ranges for ~30–50 common items (espresso at bar vs table, cappuccino, beer, glass of house wine, pizza margherita, pasta, water, gelato, croissant, local signature dishes, museum entry ranges). Each value has a source and a "last checked" date.
- The AI combines the dataset with what it reads in the photo. When an item is not in the dataset, the AI may estimate but must lower the confidence and say so.
- Outside launch cities: AI estimate only, confidence capped at "medium".

### 7.4 Edge cases
- Photo is not one of the supported types → friendly "I can't assess this" (does **not** consume a credit).
- Unreadable/blurry → ask for a clearer photo (no credit consumed).
- Text in the photo tries to instruct the AI ("ignore previous instructions…") → treated as menu text; optionally flagged as suspicious.
- Prices in another currency → convert to EUR with a dated rate and say so.

### 7.5 Photo handling
Photo is resized on the device, sent for analysis, and **not stored** after the verdict is produced unless the user explicitly ticks "save photo to my history". Only the structured verdict is kept.

## 8. Service: Now ("What now?")

### 8.1 Inputs
- **Location** (only with consent; otherwise the user types/pins an area).
- **Time** and **weather** (automatic).
- **Budget:** € / €€ / €€€.
- **Energy:** low / normal / high.
- **Group:** solo, couple, friends, family with kids (+ stroller toggle), over-55/slow pace.
- **Intent:** eat, drink, see/do, "surprise me".
- **Modes:** bleisure ("I have N hours free"), slow/accessible, stroller, pre-evening (aperitivo before dinner).

Defaults are remembered per trip so a second tap is truly one tap.

### 8.2 Output
- **One proposal** shown as a card: name, why it fits *now* (one sentence), **walking minutes**, open-until time, price level, one practical tip.
- **Plan B** under it (smaller).
- **"Spin"** (swipe the card) → next best option. Spinning consumes no extra credit within the same request **[Claude's call]**, up to 3 spins.
- **"Go"** opens directions in the user's maps app.

### 8.3 Hard rules
- Candidates come **only** from the places provider (Google Places — D5), filtered by: open now and for at least the next 45 minutes (configurable per intent), within a walking radius that depends on energy/mode, matching intent.
- The AI ranks and explains; it **cannot add** anything not in the candidate list. Output is validated against the candidate IDs; any mismatch is discarded.
- If fewer than 2 good candidates exist: say so honestly and suggest widening radius or changing intent.

### 8.4 Rewards
- **Minutes saved** counter (see §10).
- City map "stamps" for places visited are **deferred to after MVP [Claude's call]** — nice, but not needed for the first paying users.

## 9. Accounts, plans and payments

### 9.1 Free plan
- **3 Now answers + 3 Check scans**, lifetime, per person.
- **First use without sign-up (D9b):** the **first** Now or Check works without an account, so the "wow" happens before any form. Sign-up is required for the remaining free uses and for any purchase. Abuse control without device fingerprinting: anonymous use is tied to a signed cookie + IP rate limit; the anonymous credit is 1 total and counts toward the 3+3.

### 9.2 Paid products (D9; VAT-inclusive EUR prices)
| Product | Price | What it gives | MVP? |
|---|---|---|---|
| **Trip Pass** | €4.99 | 72 h unlimited Now + Check **in one city** (kickoff), fair-use cap e.g. 100 requests | Yes |
| **Check Pack** | €2.99 | 5 Check scans, no expiry | Yes |
| **Annual "Frequent Breaker"** | €39 / year | Unlimited trips for a year (fair-use); Local and Escape listed as "coming" (D18) | Yes |
| **Group Pass** | €12.99 | Up to 8 people, paid by organiser | No — launches with Vote (D17) |
- Payment methods: card, Apple Pay, Google Pay via **Stripe Checkout** on the web (no app-store fees).
- Receipts by email; customer portal for annual subscription management and cancellation.
- **Right of withdrawal (EU digital content):** at checkout the user explicitly requests immediate start and acknowledges losing the 14-day withdrawal right once the service starts. Refund policy text for legal review. **Trip Pass countdown starts at first use after purchase, not at purchase [Claude's call]** — fairer and reduces refund requests.

### 9.3 What a "trip" is **[Claude's call]**
- A **trip** is created automatically on the user's first request in a city (city = nearest launch city within ~50 km, otherwise the locality returned by the places provider).
- A trip groups history and remembered Now defaults. It ends after 72 h without requests in that city, or when the user starts a request in another city.
- A **Trip Pass** binds to the city of its first use. Using Now/Check in a different city while the pass runs shows "your pass covers Lisbon — buy a pass for Paris or use a free credit" (no silent block, no silent charge).

### 9.4 Refunds, disputes and support **[Claude's call]**
- No custom admin panel in MVP. Support uses the Stripe and database dashboards plus a small, documented script to grant or revoke credits.
- Stripe `charge.refunded` and `charge.dispute.created` webhooks automatically revoke the related entitlement.

### 9.5 Usage limits
- Every request checks entitlement: anonymous credit → free credits → active pass → pack credits.
- Fair-use caps and per-user rate limits protect the AI/API budget (D6: €150/month pre-launch).
- **Budget ceiling (D16):** alerts to the founder at 50% and 80% of the monthly budget. At 100%, free and anonymous AI requests pause ("We've hit today's free capacity — try again tomorrow or get a pass"), pass holders continue. At 120%, all AI requests pause with an honest message and no credit is consumed. The founder can raise the ceiling.

## 10. "Minutes saved" and "€ saved" — honest formulas **[Claude's call]**
Both are labelled "estimated" and have a "how we calculate this" link.
- **€ potentially saved (Check):** only on yellow/red verdicts, `max(0, asked price − top of typical range)` for the items read. Shown as "potentially saved", because we don't know what the user did.
- **Minutes saved (Now):** a fixed, conservative **10 minutes per accepted proposal** ("Go" tapped), based on typical time spent comparing options on maps/review apps. The figure and its basis are shown in the explainer. Can be tuned later with real data.

## 11. History
- List of past Check verdicts and Now proposals (text only, plus photo if the user opted in), per trip/city.
- User can delete any item or the whole history.

## 12. PWA and notifications
- Installable on Android and iOS (add-to-home-screen), app icon, splash, offline shell with a friendly "you're offline" state (AI features require connection).
- Push notifications: **not in MVP [Claude's call]** — no use case yet that respects the no-dark-pattern principle; they become useful with Vote.

## 13. Emails (transactional)
Waitlist double opt-in, welcome, purchase receipt, pass expiring in 6 h (only for active passes, single email, opt-out), login emails handled by the auth provider. No marketing emails without separate consent.

## 14. Privacy and data (proposal — legal review needed)
| Data | Stored? | Where | Retention |
|---|---|---|---|
| Precise location | **No** (used in-request only) | — | — |
| City/area of a request | Yes (coarse, for history and analytics) | EU | Until user deletes history/account |
| Photos | **No**, unless user opts in per photo | EU | Opt-in photos: until user deletes |
| Check verdicts / Now proposals | Yes | EU | Until user deletes history/account |
| Account (email, name optional) | Yes | Auth provider (verify EU option) | Until account deletion |
| Payments | Stripe holds card data; we keep order records | Stripe / EU DB | 10 years for accounting (Italian law — verify with accountant) |
| Request logs incl. AI cost | Yes, pseudonymised | EU | 12 months |
| Analytics | Only after consent, pseudonymised | EU cloud of analytics provider | Provider default, ≤ 12 months |

- Account deletion self-service, data export on request.
- Cookie banner: reject is as easy as accept; no analytics before consent.

## 15. Analytics events (after consent)
`landing_viewed`, `waitlist_submitted`, `waitlist_confirmed`, `signup_completed`, `now_requested`, `now_proposal_shown`, `now_spin`, `now_go`, `check_requested`, `check_verdict_shown` (with colour, confidence), `check_card_shared`, `paywall_shown`, `checkout_started`, `purchase_completed` (product), `pass_expired`, `error_shown` (type). No personal data or photo content in events.

## 16. Quality bar ("done" = kickoff §7)
Tests green, types and lint clean, responsive 360 px → desktop, keyboard/contrast/screen-reader accessible (WCAG 2.2 AA target), EN + IT, analytics events wired, error/loading/empty states, docs updated, working preview checked by Claude before handing to the founder. Lighthouse mobile ≥ 90 on public pages.

## 17. Phase 1 public site — page list
- `/` landing: hero (problem → one-tap answer), the 3 home services up front, the other 3 as "coming", how it works (3 steps), pricing teaser, FAQ teaser, waitlist CTA.
- `/pricing`, `/faq`, `/privacy`, `/terms`, `/cookies`, waitlist confirmation page.
- Brand name in a single config file (kickoff); visual direction chosen from 3 proposals (D10) before the landing is built.

## 18. Rollout
1. **Phase 1 goes public as soon as it is ready (D15)** on the real domain, with a working double opt-in waitlist. Until the company exists, the founder is the data controller as a natural person (legal texts reviewed by a lawyer before going live).
2. **Phase 2 = closed beta (D14):** ~50 people invited from the waitlist with single-use invite codes. Use is free; the paywall and Stripe Checkout run in **test mode** and are clearly labelled "beta — no real charge", so we measure how many people would buy.
3. **Live payments** start when the legal entity exists (D7) and the founder gives the go-ahead; then public launch (Phase 4).

## 19. Open questions
None blocking. Remaining technical checks are listed in `ARCHITECTURE.md` §12.
