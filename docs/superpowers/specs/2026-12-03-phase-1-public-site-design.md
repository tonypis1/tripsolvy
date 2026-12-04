# Phase 1 — Public website: design

> Status: **APPROVED by founder on 2026-12-04.**
> Builds on: [`PRODUCT_SPEC.md`](../../PRODUCT_SPEC.md) (§3.1, §14, §15, §16, §17, §18), [`ARCHITECTURE.md`](../../ARCHITECTURE.md), [`PLAN.md`](../../PLAN.md) Phase 1, decisions D10, D14–D16, D23–D30 in [`DECISIONS.md`](../../DECISIONS.md). Italian: [`…-design.it.md`](2026-12-03-phase-1-public-site-design.it.md).
> Items marked **[Claude's call]** are proposals the founder can override before approval.

---

## 1. Intent

Put a public site on `tripsolvy.com` that **explains TripSolvy in one look and collects real waitlist sign-ups** (double opt-in). The waitlist is the pool from which the founder picks the ~50 people of the Phase 2 closed beta (D14). Success for this phase = the site is live, legally reviewed, measurable (after consent), and people can sign up and confirm in EN and IT.

## 2. Goals, non-goals, anti-goals

**Goals**
- Landing that makes the promise obvious in the first screen: *one answer, not a list*, for 1–3 night city breaks, in the 5 launch cities.
- Show the three home services (Now, Check, Vote) as the product will look; list Plan, Escape, Local as "coming".
- Pricing and FAQ pages; waitlist with double opt-in and two optional questions (D26).
- Legal pages (privacy, terms, cookies) drafted for lawyer review, founder as natural-person controller (D15, D25).
- Cookie consent; PostHog EU loaded only after consent.
- EN (default) + IT, technical SEO, Lighthouse mobile ≥ 90, WCAG 2.2 AA.
- Go-live on `tripsolvy.com` (DNS at Hostinger, D24), Vercel Pro at go-live (D15).

**Non-goals (this phase)**
- Any app functionality (Now/Check/Vote don't work yet — the site says "coming in the beta").
- Accounts, payments, Clerk, Stripe (Phase 2).
- Programmatic city/situation SEO pages (later); a blog.
- Marketing emails / newsletters beyond waitlist transactional mails.

**Anti-goals (failure even if it "works")**
- The site implies the app already works, shows fake reviews, fake user counts, fake press logos or invented testimonials.
- The example place on the product mock could be read as a real recommendation (§5.4).
- Analytics or any non-essential cookie before consent; reject harder than accept.
- Waitlist sign-up that sends mail without confirmation, or can be abused to spam third parties.
- A pretty dark site that fails contrast or is unreadable outdoors on a phone.

## 3. Constraints

- Stack as built in Phase 0 (Next.js 16, next-intl, Tailwind 4, Zod, Vitest, Playwright, pnpm 12 release-age policy, Node 26). `eslint.config.mjs` is protected (local hook) — never edited.
- Brand name only from `src/config/brand.ts`; UI text only in `messages/{en,it}.json`.
- Env only via `src/env.ts`; **must be split into server-only and public parts before the first secret is added** (carried over from Phase 0).
- GDPR: data minimisation, EU residency where possible (Neon Frankfurt, PostHog EU, Resend EU region if available — verify).
- Design: the project's design skill (`design-taste-frontend`) applies to the landing build: no violet, no tilt, one section per screen, real photographs/UI where they fit, hover micro-motion, hero entrance once, reduced-motion respected.
- Founder actions are required for: DNS records at Hostinger, Resend domain verification, secrets in Vercel, lawyer review, Vercel Pro upgrade (OK already given, confirm price at the time).

## 4. Approaches considered (brand look)

| | Approach | Trade-off | Outcome |
|---|---|---|---|
| **A** | Three clickable throwaway mockups of the first screen | Concrete, fast, nothing big thrown away | **Chosen (D27)** |
| B | Full design system document first | Too abstract for a non-designer founder | Rejected |
| C | AI-generated landing images | Not real pages; misleading on a phone | Rejected |

The founder chose **direction 3 · Notturno** (D28).

## 5. Brand system (from "Notturno")

### 5.1 Tokens
| Token | Value | Use |
|---|---|---|
| `--bg` | `#0F1420` | page ground |
| `--surface` | `#1A2133` | cards, buttons |
| `--surface-2` | `#232C42` **[Claude's call]** | raised surfaces, borders |
| `--text` | `#F2F4F8` | body text |
| `--muted` | `#B6C2D6` | secondary text |
| `--accent` | `#FF7A3D` (tangerine) | primary actions, highlights |
| `--accent-2` | `#3DD6C4` (aqua) | secondary accent, focus ring, success |
| `--danger` | `#FF5A5F` **[Claude's call]** | errors (Check "red") |
| `--warning` | `#FFC24B` **[Claude's call]** | Check "yellow" |

All text/background pairs must pass WCAG AA (≥ 4.5:1 body, ≥ 3:1 large text/UI); buttons use dark text on tangerine — verify every pair in tests.

### 5.2 Light theme **[Claude's call]**
Notturno is dark-first. A light variant (warm off-white ground, same accents darkened for contrast) is applied automatically when the visitor's system prefers light, plus a manual toggle in the footer. Reason: readability outdoors in daylight on phones (target users are walking in a city) and accessibility.

### 5.3 Type
- Headings: **Bricolage Grotesque** (variable, 700–800); text: **Figtree** (400–600). Loaded with `next/font` (self-hosted at build, no Google request at runtime — privacy), subsets latin + latin-ext.
- Replaces the scaffold's Geist/Arial (carried over from Phase 0).
- Scale (mobile → desktop): h1 44→72 px, h2 32→48, body 16→18, small 14. Line length ≤ 70ch.

### 5.4 Shapes, icons, motion
- Radius **round** (consumer app): cards 20–24 px, buttons 999 px or 20 px.
- The Now proposal is shown as a **card you can "spin"** (swipe/next) — straight, not rotated (no tilt); the aqua offset shadow from the mockup is kept.
- Icons: one consistent open-source UI icon set (e.g. Lucide) for Now/Check/Vote and UI **[Claude's call]** — no emoji in the real site.
- **Example content in mocks is clearly fictional** (e.g. "Tasca do Largo" is invented) and marked as an example in visually-hidden text, never presented as a real recommendation.
- Motion: hero enters once on load; hover lift 2 px on cards, button press; one "dealt moment" on the landing: the Now card spins through 3 example proposals (≤ 4 s cycle, pause on hover/focus, static under `prefers-reduced-motion`).

### 5.5 Voice
Complicit, playful, second person ("tu" in IT, "you" in EN), short sentences, concrete numbers (minutes on foot, € saved). Never: superlatives without data, fake urgency, guilt. Hero line from the mockup: IT "E adesso? Te lo diciamo noi." / EN "What now? We'll tell you." **[Claude's call on EN wording]**.

## 6. Site map and page content

All pages exist under `/en/...` and `/it/...` with `hreflang` alternates.

### 6.1 Landing `/` (sections, one per screen on desktop)
1. **Hero** — h1 (voice line) + one-sentence promise naming the category and audience ("short city breaks, 1–3 nights, in Rome, Paris, Barcelona, Lisbon, Amsterdam") + waitlist CTA + a phone mock of the home screen (three buttons, the Now card).
2. **How it works** — 3 steps: ask → we pick among real, open places → one answer + plan B.
3. **Now** — what it does, the spinning card moment, the modes (bleisure, stroller, slow pace, pre-evening).
4. **Check** — photo of a menu → traffic-light verdict mock, "it's an estimate" line visible.
5. **Vote** — group link, ~20 swipes, "coming with the beta".
6. **Also coming** — Plan, Escape, Local as three small cards.
7. **Pricing teaser** — Trip Pass €4.99 (72 h, one city), Check Pack €2.99 (5 scans), Annual €39/year (D9, D18); "free to try: 3 Now + 3 Check, the first without an account" (D9b); link to `/pricing`.
8. **FAQ teaser** — 4 questions, link to `/faq`.
9. **Waitlist** — form (§7) + what happens next.

Footer: language switch, theme toggle, legal links, contact email, "cookie settings" link.

### 6.2 `/pricing`
The three MVP products (D9, D17, D18) with what each includes, VAT-inclusive EUR, "Group Pass arrives with Vote", free tier, honest note that **payments open with the beta** (no checkout in Phase 1).

### 6.3 `/faq`
~10 Q&A: what it is, which cities, how places are chosen (real places, verified hours, no invented places), is Check reliable (estimate), privacy (location only with consent, photos deleted), affiliations never influence picks, prices, when the beta starts, how to join, how to delete my data.

### 6.4 Legal: `/privacy`, `/terms`, `/cookies`
Drafted by Claude in EN and IT from PRODUCT_SPEC §14 and the actual Phase 1 processing (waitlist, consent, analytics, hosting); controller = founder by full name + `infots@tripsolvy.com` (D29, D30; no postal address unless the lawyer requires it); clearly marked "draft — under legal review" **until the founder confirms the lawyer's approval**; go-live blocked until then.

### 6.5 Waitlist pages
`/waitlist/confirm?token=…` (confirmed / expired / already confirmed), `/waitlist/unsubscribe?token=…`.

### 6.6 404
Localized 404 with text in the server HTML (fix carried over from Phase 0); global 404 for non-localized paths.

## 7. Waitlist (double opt-in)

**Form fields:** email (required); next city (optional select: the 5 launch cities + "other"); who you travel with (optional select: solo, couple, friends, family with kids, work trip, other); consent checkbox for the confirmation email + privacy link (required); hidden honeypot field. Language recorded from the page.

**Flow**
1. `POST` server action → validate (Zod) → rate limit (per IP hash and per email) → if email already confirmed: show the same success message (no account enumeration) → else upsert pending row with a random token (store only its SHA-256 hash), expiry **48 h** **[Claude's call]**.
2. Send confirmation email via Resend in the visitor's language (React Email template), from and with reply-to `infots@tripsolvy.com`, the single mailbox (D29).
3. Click → confirm page sets `confirmed_at`, shows "you're in" + what happens next; a welcome email is **not** sent (keep it to one email) **[Claude's call]**.
4. Every email has an unsubscribe link; unsubscribe deletes the row (data minimisation) **[Claude's call]**.
5. Unconfirmed rows are deleted after 7 days by a scheduled job (Vercel Cron) **[Claude's call]**.

**Edge cases [Claude's call]**
- Pending email re-submitted: a new token replaces the old one and a new email is sent, at most once every 10 minutes and 3 times per 24 h per email; beyond that the same success message is shown and nothing is sent.
- Already confirmed email re-submitted: same success message, **no email sent**; the server does the same work path (enqueue → skip) so response time does not reveal membership.
- Expired or unknown token: page says the link expired and shows the form again to re-subscribe (no resend button that could be scripted).
- Unsubscribe: deletes the row and keeps only a SHA-256 hash of the email in `waitlist_suppressions`, so no further mail is ever sent to it; a new sign-up from that address is allowed but still needs the double opt-in click, which lifts the suppression.

**Data (Neon, EU)** — table `waitlist`: `id, email (unique, lower-cased), locale, next_city?, travel_party?, token_hash, token_expires_at, last_sent_at, sends_24h, confirmed_at?, consent_text_version, created_at, ip_hash?` (no raw IP); table `waitlist_suppressions`: `email_hash, created_at`. No marketing use beyond beta invites and launch news, stated in the form.

**Consent text [Claude's call]:** the checkbox text and the privacy notice summary live in `messages/*.json`; `consent_text_version` is a constant in code bumped whenever that text changes; the lawyer reviews it together with the legal pages.

**Environments [Claude's call]:** previews use a Neon branch per PR (Vercel–Neon integration) and send email only to an allow-list of test addresses (`WAITLIST_EMAIL_ALLOWLIST`, server-only); production sends to anyone. CI and E2E never call Resend (mocked); Upstash and PostHog are disabled in CI.

**Abuse control:** honeypot + per-IP and per-email rate limits (Upstash Redis, free tier) **[Claude's call]**; no CAPTCHA (accessibility, privacy).

## 8. Consent and analytics

- Own lightweight consent banner (no third-party CMP) **[Claude's call]**: two categories — *necessary* (language cookie `NEXT_LOCALE`, 1 year; consent cookie, 6 months) and *analytics* (PostHog). "Reject" and "Accept" equally prominent; "Settings" to choose; re-open from the footer. Both cookies are listed in `/cookies`.
- PostHog EU Cloud loaded **only after** analytics consent; no autocapture of form values; events (PRODUCT_SPEC §15 subset): `landing_viewed`, `waitlist_submitted`, `waitlist_confirmed`, `cta_clicked`, `locale_switched`, `pricing_viewed`, `faq_opened`.
- Error monitoring (Sentry) **deferred to Phase 2** **[Claude's call]** — no Sentry account exists yet (D4) and Vercel logs are enough for a static marketing site.

## 9. SEO

Per-page `generateMetadata` (title, description, canonical, hreflang EN/IT/x-default), `sitemap.xml`, `robots.txt` (production allows, previews `noindex`), Open Graph/Twitter images generated per locale with `next/og` in the brand style, JSON-LD `Organization` + `WebSite`. Canonical base URL from `NEXT_PUBLIC_SITE_URL` in production; previews derive it from Vercel's system URL (carried over from Phase 0). Fix: unknown dotted root paths must return 404 on the first request (carried over).

## 10. Quality bar

PRODUCT_SPEC §16: tests green, types/lint clean, responsive 360 px → desktop, keyboard/contrast/screen-reader (WCAG 2.2 AA), EN + IT, analytics events wired, error/loading/empty states, docs updated, preview checked. Lighthouse mobile ≥ 90 on every public page, measured in CI against a local production build (previews are behind Vercel login) **[Claude's call: Lighthouse CI step]**.

**Pictures [Claude's call]:** the product is shown with HTML/CSS mocks of the app screens (Now card, Check verdict, Vote swipe), which are the "real UI" of a product that doesn't exist yet; city atmosphere uses licensed photographs of the 5 launch cities (e.g. Unsplash licence), credited in one footer line, never presented as users or customers. Design skill gate on the landing.

## 11. Go-live (founder + Claude)

1. Founder: Vercel → add `tripsolvy.com` (+ `www` redirect); Hostinger DNS records as Vercel shows them (guide `docs/guides/dns-hostinger.it.md`).
2. Founder: Resend → add domain, add SPF/DKIM (and DMARC) records at Hostinger; the mailbox `infots@tripsolvy.com` (D29) already exists at Hostinger and receives replies and privacy requests.
3. Founder: secrets in Vercel (Resend API key, Upstash, PostHog public key; Neon via the Vercel integration).
4. Founder: lawyer approves legal texts → Claude removes the "draft" banners.
5. Founder: upgrade Vercel to Pro (D15) → Claude deploys to production → smoke test (waitlist end-to-end with a real inbox, consent, both locales, Lighthouse).

## 12. Carried over from Phase 0 (must be done in Phase 1)
- Split `src/env.ts` into server-only and public before secrets.
- Preview site URL from Vercel system variables; production from `NEXT_PUBLIC_SITE_URL`.
- 404 text in server HTML; dotted-path first-request 404.
- Fonts via `next/font` (remove Geist/Arial leftovers).
- Vitest config `.mts` (CJS warning), brand guard `process.cwd()` → file URL.
- `src/config/brand.ts` `supportEmail` changes from `support@tripsolvy.com` to `infots@tripsolvy.com` (D29).

## 13. Left to the builder
Component breakdown, exact copy wording within the voice and facts above (founder reviews copy in the preview), photo/illustration choices within the design skill rules, test file layout, Upstash vs. alternative if free tier terms changed (verify), React Email template structure, exact cron schedule.
