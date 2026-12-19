# TripSolvy — Decision Log

Each entry: date, question, decision, rationale. Newest at the bottom.

## 2026-12-02 — Brainstorming round 1

| # | Topic | Decision | Notes |
|---|---|---|---|
| D1 | Success metric (6 months) | **Paying users** | Drives priority: payments are part of the first release, not later. |
| D2 | MVP scope | **Check + Now + Stripe payments** (as in kickoff) | Claude had suggested Check-first to avoid places-data cost; founder chose the full kickoff scope. |
| D3 | Launch cities | **Rome, Paris, Barcelona, Lisbon, Amsterdam** | High city-break volume, many tourist traps. |
| D3b | Languages | **English (default) + Italian** at launch | Italian stays second language even with an international target. Spanish, French, German later. |
| D4 | Active accounts | Vercel, Neon, Clerk, Stripe, Resend, PostHog, Anthropic API | **Google Cloud not active** — affects places-data provider choice for Now. |
| D4b | Repository visibility | **Public** (`tonypis1/tripsolvy`) | Consequence: prompts, pricing logic and docs are visible. Secrets never in repo (always). |

Round 1 confirmed by founder on 2026-12-02.

## 2026-12-02 — Brainstorming round 2

| # | Topic | Decision | Notes |
|---|---|---|---|
| D5 | Places & opening-hours provider (Now) | **Google Places API**, behind a provider abstraction | Best hours/ratings coverage in Europe; per-SKU monthly free thresholds since Mar 2025. Founder must create a Google Cloud billing account (guided). Caching limits in Maps Platform ToS to be verified before architecture. Possible cost optimisation: open data for candidate pool, Google only to verify finalists. |
| D6 | Monthly AI + API budget (pre-launch) | **Up to €150/month** | Automatic alerts at 80%. |
| D7 | Legal entity / VAT number | **Not yet registered** | Development proceeds with Stripe test mode and placeholder legal data. Live mode blocked until entity exists. |
| D8 | PR merge autonomy | **Founder approves every PR** before merge | Revisit later. Prod deploys, spending and irreversible ops always need founder OK regardless. |

## 2026-12-02 — Brainstorming round 3

| # | Topic | Decision | Notes |
|---|---|---|---|
| D9 | Pricing | **Trip Pass €4.99 / 72h, Group Pass €12.99 (≤8 people), Annual €39** kept. **Pay-per-use replaced by a "5 Check scans for €2.99" pack** | Prices are VAT-inclusive for EU consumers. €0.99 single charge loses >25% to Stripe fixed fee. Exact Stripe fees to verify. |
| D9b | Free plan | 3 Now + 3 Check (kickoff) | **Open:** Claude proposed first answer without sign-up, sign-up required for the rest — awaiting founder confirmation. |
| D10 | Brand | **Claude proposes** | 3 distinct visual directions to compare before homepage work. |
| D11 | Check-in cadence | **End of each phase** (as in kickoff) | |
| D12 | Code location | **`C:\dev\tripsolvy`**, outside OneDrive | Avoids OneDrive sync conflicts with `node_modules`/`.git`. GitHub is the backup. |

## 2026-12-02 — Approach

| # | Topic | Decision | Notes |
|---|---|---|---|
| D13 | Code organisation | **A — single Next.js app** with internal modules (public site, app, API, AI logic) | Simplest for a solo founder; one Vercel deploy with PR previews. Rejected: B monorepo (premature until Expo is confirmed — extraction later ≈ 1 day), C separate backend (double deploys/costs, no benefit). |

## 2026-12-02 — Round 4 (after builder check of spec + architecture)

| # | Topic | Decision | Notes |
|---|---|---|---|
| D14 | Who uses the app after Phase 2 | **Closed invite-only beta**, ~50 people from the waitlist, free use, paywall in Stripe test mode to measure purchase intent | Founder opens the legal entity in parallel; live payments when it exists. Target date: not set. |
| D15 | Phase 1 site public? | **Yes, online as soon as ready, with a real waitlist** | Founder as natural-person data controller until the company exists (legal review). Domain + Resend sending domain move up to Phase 1. Vercel Pro from public launch of Phase 1 (founder OK given; ~$20/month, confirm price at the time). |
| D16 | Budget ceiling behaviour (D6 €150) | **Stepped automatic cap**: alerts at 50% and 80%; at 100% free/anonymous AI requests pause, pass holders continue; at 120% all AI requests pause with an honest message | Protects against abuse (public repo, free credits). |
| D9b | First use without sign-up | **Yes** — 1 anonymous credit (signed cookie + IP rate limit), then sign-up | Resolves open item. |
| D17 | Group Pass | **Launches with Vote** (Phase 3), not in MVP | |
| D18 | Annual pass | **Available at MVP launch** as "unlimited trips for a year", Local/Escape listed as "coming" | |
| D19 | Check reference prices | **Curated dataset for the 5 cities**, researched by Claude with sources, reviewed by founder | |
| D20 | AI model | **Start on Claude Opus 5.5**; after an eval on ~30 real photos + 30 Now scenarios, founder chooses between Opus 5.5 and Haiku 5.5 with quality/cost numbers | |

## 2026-12-02 — Approval

- **D21:** Founder approved `PRODUCT_SPEC.md` and `ARCHITECTURE.md` (Italian translations `*.it.md` kept in sync; English is the reference). Next: `PLAN.md`.

## Tooling (not product)
- 2026-12-02: updated plugins impeccable 4.8.2 → 4.13.0 and claude-hud 0.15.3 → 0.17.2 (founder approved).

## 2026-12-02 — Plan approval

- **D22:** Founder approved `PLAN.md` (roadmap) and the Phase 0 detailed plan. Execution mode: **subagent-driven** (fresh implementer + reviewer per task, whole-branch review at the end).

## 2026-12-03 — Phase 0 closed

- **D23:** Phase 0 merged (PR #1, merge commit `bb50271`); production deploy live on `tripsolvy.vercel.app`. Founder asked Claude to merge.

## 2026-12-03 — Phase 1 brainstorming

| # | Topic | Decision | Notes |
|---|---|---|---|
| D24 | Domain & trademark | **`tripsolvy.com` bought by the founder at Hostinger**; founder checked EUIPO/TMview — no registered marks with this name | DNS is managed at Hostinger (guide needed for Vercel + Resend records). |
| D25 | Legal pages identity | **Founder's full name + a dedicated contact email** (e.g. `privacy@tripsolvy.com`) as natural-person data controller | Lawyer review before go-live (D15). |
| D26 | Waitlist fields | **Email + two optional questions**: next city to visit, who you travel with | Helps pick a varied ~50-person beta (D14) while keeping data minimal. |
| D27 | How to choose the brand look | **Approach A**: three clickable throwaway mockups of the first screen, founder picks or mixes | Rejected: design system first (too abstract), AI-generated images (not real pages). |
| D28 | Brand direction | **3 · Notturno** — night blue `#0F1420`, surface `#1A2133`, tangerine `#FF7A3D`, aqua `#3DD6C4`, light text `#F2F4F8`; Bricolage Grotesque (headings) + Figtree (text); playful, complicit tone ("E adesso? Te lo diciamo noi."); Now proposal shown as a card to "spin" | Mockup: `.superpowers/brainstorm/…/brand-directions.html` (local, not committed). |
| D29 | Email on the domain | **Single mailbox `infots@tripsolvy.com`** (Hostinger) for contact, privacy requests, and as sender/reply-to of waitlist emails | No `privacy@`/`ciao@` addresses. |
| D30 | Postal address on legal pages | **Not for now**: founder's full name + `infots@tripsolvy.com`; the lawyer decides if an address is required | Data minimisation. |

- **D31 (2026-12-04):** Founder approved the Phase 1 design (`docs/superpowers/specs/2026-12-03-phase-1-public-site-design.md`, Italian `.it.md`). Next: Phase 1 detailed plan.
- **D32 (2026-12-04):** Founder approved the Phase 1 detailed plan (`docs/superpowers/plans/2026-12-04-phase-1-public-site.md`). Execution: **subagent-driven**. Design + plan ship with the Block A PR.
- **D33 (2026-12-04):** Landing app mocks with invented places carry a **visible "Example" / "Esempio" tag** (not only a screen-reader label), so no one mistakes them for real recommendations. Implemented in the Block B fix wave.
- **D34 (2026-12-06):** For now the **data controller is the founder as a natural person, Tony Pis** (name confirmed by the founder as on his ID documents), contact `infots@tripsolvy.com`, no postal address (D30). A company will be incorporated later. The legal pages say "{brand} is a service run by Tony Pis" / "{brand} è un servizio gestito da Tony Pis" and state that, when the company is incorporated, the notice will be updated and people on the waitlist will be told by email. Value lives in `src/config/legal.ts`.
- **D35 (2026-12-06):** The founder reports that the **lawyer approved all legal texts without changes**: privacy notice, terms and cookie policy (EN + IT), the waitlist consent text, the confirmation email and the cookie banner, as sent in the review pack. No text changes, so `CONSENT_TEXT_VERSION` stays `2026-12-04`. `LEGAL.reviewedByLawyer` is now `true` and the draft banner is gone. Any later material change to these texts needs a new review.
- **D45 (2026-12-18):** The founder reports that the **lawyer had no comments on the 16 questions of the beta review pack**, so the legal texts stay as they are: **no minimum age** and **no postal address** (D30 stands). The founder also decided to **email a short notice to every confirmed waitlist address, invited or not, before the invites** (same day): the closed beta is opening, not everyone gets an invite in this first round, and the privacy notice, terms and cookie policy were updated on 2026-12-17, with links to the three pages. EN/IT in each person's waitlist language, no tracking, nothing else. Sent with `pnpm admin:send-notice` (dry run, then `--confirm <count>` after the founder's OK on the count; each address gets it once, recorded in `waitlist_notices`, migration 0008, additive, applied with the founder's OK). Runbook: `docs/guides/beta-launch.it.md`, step 8b.
- **D36 (2026-12-07):** **Vercel Pro is deferred** (changes D15's timing). The founder wants to build the app and win the first customers before paying. **Go-live happens on Vercel Hobby**: domain, waitlist and announcement. Claude flagged the risk and the founder accepted it: Vercel's Terms limit Hobby to "personal or non-commercial use", and a site that promotes a future paid product could count as commercial, so Vercel could pause the project. **Switch to Pro** (≈ $20/month) at the first paying customer, or at once if Vercel sends any notice about Hobby usage, whichever comes first. Hobby limits that matter: one function region (`fra1`, already the case), daily cron (already the case), included-usage caps.

## 2026-12-08 — Phase 2 brainstorming

- **D37 (2026-12-08):** Phase 2 is a **free closed beta**, as in the plan: Stripe runs in test mode only, and live payments start after the legal entity exists (D7). **Release in one go:** build all of Phase 2 (tasks 2.1–2.18) in five blocks, then open once to ~50 invitees. Rejected: real payments in the beta; two waves; one service at a time.
- **D38 (2026-12-08):** Founder approved the Phase 2 design (`docs/superpowers/specs/2026-12-08-phase-2-closed-beta-design.md`, Italian `.it.md`). The founder answered the two open questions from the builder review:
  - **Test purchases unlock the product, with limits:** one active Trip Pass at a time; at most 3 test purchases per user; fair-use caps. Test entitlements expire at the end of the beta and never carry into live mode.
  - **The anonymous first use (D9b) works only from an invite link during the beta.**

  With the approval the founder also accepted Claude's calls in design §9: the Check city comes from the trip; invite codes are not bound to the email; the beta fair-use numbers; the ceiling stays €150. Next: Phase 2 detailed plan.
- **D39 (2026-12-08):** Founder approved the Phase 2 detailed plan (`docs/superpowers/plans/2026-12-08-phase-2-closed-beta.md`, 5 blocks, 25 tasks). Execution: **subagent-driven**. The design and the plan ship with the Block A PR, as in Phase 1 (D32).
- **D40 (2026-12-09):** **Check model: Claude Haiku 5.5** (`claude-haiku-5-5`), chosen by the founder after the first real Check eval: both Opus 5.5 (147/150) and Haiku 5.5 (146/150) passed 30/30 cases, and Haiku costs about 1/30 per Check (≈ €0.001 vs ≈ €0.03). Shipped in PR #11, which also grades the eval confidence after the production caps. Re-run the eval with real phone photos once beta users send some (< €1). Now's model is chosen after the Now eval (Task 15).
- **D41 (2026-12-09):** **Now takes its places from OpenStreetMap (Overpass API), not Google Places.** Claude read the Google Maps Platform EEA terms before Block C (design §9) and found two blockers: (1) for customers billed in the EEA, Places API content (other than place ID and coordinates) may be used only for a closed list of nine "Permitted Uses", and travel recommendations are not on it; (2) combining Google Maps Content with LLM output counts as "creating content", allowed only through Google's own agent tools. OpenStreetMap is free, its licence (ODbL) allows this use with the attribution "© OpenStreetMap contributors", and a count in the five city centres (1.2 km radius) found hundreds of food and drink places with opening hours in each (Rome 307, Paris 1,141, Barcelona 474, Lisbon 466, Amsterdam 770). Trade-offs accepted by the founder: no star ratings or price levels, some hours may be out of date (the card says "check on site"), and the public Overpass server is for moderate use (fine for ~50 beta users; a dedicated instance may be needed later). Opening hours are parsed by a small in-house parser (no LGPL dependency). The Google key the founder created was never used; it and the `GOOGLE_PLACES_API_KEY` Preview variable can be deleted. A question about Google's agent tools can go in the lawyer pack as a future option.
- **D42 (2026-12-09):** **Now reads the launch cities' places from a local copy of OpenStreetMap in Neon**, refreshed by the daily cron one city per day. During Claude's live check the public Overpass servers took 42 s and then answered 502 for several minutes, which is too slow and too fragile for a per-request call. Outside the launch cities (city `other`) Now still asks Overpass live with a short timeout and a friendly error. Plan: Task 12b. Needs migration 0004 (additive), applied by the founder's OK, preview first.
- **D43 (2026-12-10):** **Now model: Claude Haiku 5.5** (`claude-haiku-5-5`), chosen by the founder after the first real Now eval (30 invented scenarios, cost €0.34): Opus 5.5 148/150, Haiku 5.5 146/150, both 30/30 with no invented places; Haiku costs ≈ €0.03 per 100 requests vs ≈ €1.11 and answers faster (p50 3.0 s vs 5.0 s). One Haiku reason came back in English for an Italian user: watch the reply language in the beta and strengthen the prompt (or switch Now to Opus) if it repeats. Report: `docs/reports/2026-12-model-choice.it.md`.
- **D44 (2026-12-17):** The founder reports that the **lawyer approved the closed-beta legal texts** (privacy notice, terms and cookie policy, EN + IT, dated 2026-12-17, as sent in the review pack) and that **the beta can open on the free Vercel plan** (question 6 of the pack; Vercel's public DPA names only Pro and Enterprise). No text changes; `LEGAL.reviewedByLawyer` is `true` again and the draft banner is gone. D36 still holds for the separate risk in Vercel's Terms (Hobby is for non-commercial use): move to Pro at the first paying customer or at any Vercel notice. Any later material change to these texts needs a new review.
- **D46 (2026-12-19):** **Strasbourg and Colmar join the launch cities** (city codes `strasbourg` and `colmar`, both `Europe/Paris`), asked for by the founder before a real trip there. Now reads their places from the local OpenStreetMap copy, like the other launch cities (until the daily cron has refreshed each one, Now asks Overpass live there, as before); the refresh rotation grows to seven cities, so a city counts as overdue after 8 days instead of 6. Check gets a curated Strasbourg dataset (40 items, sources and dates in `strasbourg.json`, to be reviewed by the founder as in D19); its taxi values are the national 2026 maxima (4.48 EUR flag fall, 1.30 EUR per km), not the Bas-Rhin order, which Claude could not find. Colmar has no curated dataset yet (too few recent public sources), so Check there works as outside the launch cities: AI estimate only, confidence capped at low (`CITIES_WITHOUT_PRICE_REF`). The landing page and the waitlist form still show the first five cities. Needs migration 0009 (widens the city check constraints, additive), applied before the deploy, by the founder's OK.
