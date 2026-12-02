# Phase 0 — Foundations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A production-grade but feature-empty Next.js app for TripSolvy: typed, linted, tested, bilingual (EN/IT) skeleton, CI on GitHub Actions, previews on Vercel (EU).

**Architecture:** Single Next.js App Router app (approach A, D13) in the repo root `C:\dev\tripsolvy`. Brand strings come only from `src/config/brand.ts`; UI text only from `messages/{en,it}.json`; environment variables only through `src/env.ts`.

**Tech Stack:** Next.js (App Router, latest stable), TypeScript strict, Tailwind CSS, pnpm, next-intl, Zod, Vitest, Playwright, ESLint (flat config) + Prettier, GitHub Actions, Vercel.

**Spec:** [`docs/PRODUCT_SPEC.md`](../../PRODUCT_SPEC.md), [`docs/ARCHITECTURE.md`](../../ARCHITECTURE.md), roadmap [`docs/PLAN.md`](../../PLAN.md).

## Global Constraints
- Code, file names, comments, commits in **English**; Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `ci:`).
- **All dependency versions = latest stable on the day of execution**, checked on npm/official docs; pin exact versions in `package.json` (`save-exact=true` in `.npmrc`).
- Node.js = current **Active LTS** (verify on nodejs.org); declare it in `package.json#engines` and `.nvmrc`.
- Locales: `en` (default), `it`. URL shape `/{locale}/...`.
- The literal `TripSolvy` may appear **only** in `src/config/brand.ts` (plus docs/markdown). Brand name in UI text goes through the `{brand}` message placeholder.
- No secrets in the repo; `.env*` ignored except `.env.example`.
- Vercel functions region: `fra1`.
- Work on branch `chore/phase-0-foundations` (git worktree per `superpowers:using-git-worktrees`). **Pushing the branch and opening the PR happen only after the founder's go at execution start; merging only with founder approval (D8).**
- Windows host: use forward slashes in scripts; line endings normalised to LF.

## Review Focus
1. **Unknown locale** (`/de`, `/xx/anything`) → a 404 page, never a server error. *(test in Task 5)*
2. **Root `/` language negotiation:** `Accept-Language: it-IT` → `/it`; unsupported language (e.g. `ja`) → `/en`. *(test in Task 5)*
3. **Missing/invalid env var** → build/startup fails with a message naming the variable, not a vague crash. *(test in Task 6)*
4. **CRLF line endings from Windows** → formatting check must still pass in CI (Linux). *(`.gitattributes` in Task 1, `format:check` in CI Task 8)*
5. **`.env.local` accidentally committed** → impossible: ignored, and CI asserts it. *(Task 1 + CI step in Task 8)*

---

### Task 1: Repository init

**Files:**
- Create: `.gitignore`, `.gitattributes`, `.editorconfig`
- Existing (commit as-is): `TRIPSOLVY_KICKOFF.md`, `docs/**`

**Interfaces:**
- Produces: git repo with `origin = https://github.com/tonypis1/tripsolvy.git`, default branch `main`.

- [ ] **Step 1:** `git init -b main` in `C:\dev\tripsolvy`; `git remote add origin https://github.com/tonypis1/tripsolvy.git`.
- [ ] **Step 2:** Create `.gitignore` = the standard Next.js ignore list **plus** `.env*` and `!.env.example`, `.vercel`, `playwright-report/`, `test-results/`, `coverage/`.
- [ ] **Step 3:** Create `.gitattributes` with `* text=auto eol=lf` and binary rules for `*.png *.jpg *.ico *.woff2`.
- [ ] **Step 4: Verify ignore rules**
  Run: `New-Item .env.local -ItemType File; git check-ignore -v .env.local; git check-ignore .env.example; Remove-Item .env.local`
  Expected: first command prints the matching `.gitignore` rule; second prints nothing (exit code 1 = not ignored).
- [ ] **Step 5: Commit**
  `git add -A && git commit -m "chore: initialise repository with project docs"`

### Task 2: Next.js scaffold

**Files:**
- Create: `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `src/app/layout.tsx`, `src/app/globals.css`, `.npmrc`, `.nvmrc`

**Interfaces:**
- Produces: scripts `dev`, `build`, `start`; `@/*` path alias → `src/*`.

- [ ] **Step 1:** Scaffold in a temporary folder (repo is not empty): `pnpm create next-app@latest ../tripsolvy-scaffold --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-pnpm`, then move all generated files into the repo root without overwriting `docs/`, `.gitignore`, `.gitattributes`; delete the temp folder. Remove the generated demo content and the generated `README.md`.
- [ ] **Step 2:** `tsconfig.json`: ensure `"strict": true`, add `"noUncheckedIndexedAccess": true`. `.npmrc`: `save-exact=true`. `.nvmrc` + `package.json#engines.node` = Active LTS major.
- [ ] **Step 3: Verify**
  Run: `pnpm build`
  Expected: build succeeds with no type errors.
- [ ] **Step 4: Commit** — `chore: scaffold Next.js app with TypeScript strict and Tailwind`

### Task 3: Quality tooling

**Files:**
- Create: `vitest.config.ts`, `playwright.config.ts`, `.prettierrc.json`, `.prettierignore`, `tests/unit/sanity.test.ts`
- Modify: `eslint.config.mjs`, `package.json` (scripts)

**Interfaces:**
- Produces scripts: `lint`, `format`, `format:check`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `test:e2e` (`playwright test`), `check` (= lint + format:check + typecheck + test).
- Vitest: `environment: "node"` by default, `include: ["tests/unit/**/*.test.ts", "tests/lint/**/*.test.ts"]`, `@` alias resolved.
- Playwright: `testDir: "tests/e2e"`, `webServer` = `pnpm build && pnpm start` on port 3000, `baseURL` from `PLAYWRIGHT_BASE_URL` or `http://localhost:3000`, projects `chromium` (desktop) and `mobile-chromium` (viewport 360×740).

- [ ] **Step 1: Write the failing test** `tests/unit/sanity.test.ts`: `expect(1 + 1).toBe(2)`.
- [ ] **Step 2:** Run `pnpm test` → Expected: FAIL (vitest not installed / no config).
- [ ] **Step 3:** Install and configure Vitest, Playwright (`pnpm exec playwright install chromium`), Prettier (+ `prettier-plugin-tailwindcss`), `eslint-config-prettier`; add scripts.
- [ ] **Step 4:** Run `pnpm check` → Expected: all green.
- [ ] **Step 5: Commit** — `chore: add lint, format, typecheck, Vitest and Playwright tooling`

### Task 4: Brand configuration + lint guard

**Files:**
- Create: `src/config/brand.ts`, `tests/unit/brand.test.ts`, `tests/lint/brand-rule.test.ts`
- Modify: `eslint.config.mjs`

**Interfaces:**
- Produces:
  ```ts
  export const brand: {
    name: string;            // "TripSolvy"
    legalName: string;       // placeholder until the legal entity exists (D7)
    domains: { primary: string; secondary: string }; // "tripsolvy.com", "tripsolvy.app"
    supportEmail: string;    // "support@tripsolvy.com"
  };
  ```

- [ ] **Step 1: Write failing tests**
  - `brand.test.ts`: `brand.name` is a non-empty string; `brand.domains.primary` matches `/^[a-z0-9-]+\.[a-z]+$/`; `brand.supportEmail` ends with `@${brand.domains.primary}`.
  - `brand-rule.test.ts`: uses `new ESLint({ overrideConfigFile: "eslint.config.mjs" })` and `lintText('const x = "TripSolvy";', { filePath: "src/app/page.tsx" })` → expects exactly one message with `ruleId === "no-restricted-syntax"`; the same text with `filePath: "src/config/brand.ts"` → zero messages.
- [ ] **Step 2:** Run `pnpm test` → Expected: FAIL.
- [ ] **Step 3:** Create `brand.ts`; in `eslint.config.mjs` add `no-restricted-syntax` for selectors `Literal[value=/tripsolvy/i]` and `TemplateElement[value.raw=/tripsolvy/i]` with message "Use brand.name from src/config/brand.ts", disabled for `src/config/brand.ts`.
- [ ] **Step 4:** Run `pnpm test && pnpm lint` → Expected: PASS.
- [ ] **Step 5: Commit** — `feat: centralise brand configuration with lint guard`

### Task 5: i18n skeleton (EN/IT)

**Files:**
- Create: `src/i18n/routing.ts`, `src/i18n/request.ts`, `src/middleware.ts` (named `proxy.ts` if the installed Next.js major requires it — follow current next-intl docs), `messages/en.json`, `messages/it.json`, `src/app/[locale]/layout.tsx`, `src/app/[locale]/page.tsx`, `src/app/[locale]/not-found.tsx`, `tests/unit/i18n-parity.test.ts`, `tests/e2e/i18n.spec.ts`
- Modify: `next.config.ts` (next-intl plugin), `src/app/layout.tsx`

**Interfaces:**
- Produces: `routing = defineRouting({ locales: ["en", "it"], defaultLocale: "en" })`; `type Locale = (typeof routing.locales)[number]`.
- Message keys (both files): `Home.title` = EN `"{brand} — coming soon"` / IT `"{brand} — in arrivo"`; `Home.tagline` = EN `"Short city breaks, solved in seconds."` / IT `"City break brevi, risolti in pochi secondi."`; `NotFound.title` = EN `"Page not found"` / IT `"Pagina non trovata"`.
- Home page renders `<h1>` with `Home.title` (brand from `brand.name`) and `<p>` with `Home.tagline`; `<html lang>` = active locale.

- [ ] **Step 1: Write failing tests**
  - `i18n-parity.test.ts`: recursively collects dotted keys of `messages/en.json` and `messages/it.json`; `expect(itKeys).toEqual(enKeys)`; every value is a non-empty string; every value containing `{brand}` in EN also contains it in IT.
  - `i18n.spec.ts` (Playwright):
    - `GET /en` → `h1` contains "coming soon"; `html[lang="en"]`.
    - `GET /it` → `h1` contains "in arrivo"; `html[lang="it"]`.
    - `GET /` with header `Accept-Language: it-IT,it;q=0.9` → final URL ends with `/it`.
    - `GET /` with `Accept-Language: ja` → final URL ends with `/en`.
    - `GET /de` → response status 404 and page shows "Page not found".
- [ ] **Step 2:** Run `pnpm test && pnpm test:e2e` → Expected: FAIL.
- [ ] **Step 3:** Install next-intl, implement routing, request config, middleware/proxy, locale layout (`generateStaticParams` for both locales, `notFound()` for unknown locale), pages, messages.
- [ ] **Step 4:** Run `pnpm test && pnpm test:e2e` → Expected: PASS.
- [ ] **Step 5: Commit** — `feat: add EN/IT locale routing with message parity test`

### Task 6: Typed environment variables

**Files:**
- Create: `src/env.ts`, `.env.example`, `tests/unit/env.test.ts`
- Modify: `next.config.ts` (import `./src/env` so validation runs at build)

**Interfaces:**
- Produces:
  ```ts
  export function parseEnv(source: Record<string, string | undefined>): Env; // throws EnvError
  export class EnvError extends Error { readonly variables: string[] }
  export const env: Env; // parseEnv(process.env)
  type Env = {
    NODE_ENV: "development" | "test" | "production";
    NEXT_PUBLIC_SITE_URL: string; // valid URL
    VERCEL_GIT_COMMIT_SHA?: string;
  };
  ```
- Phase 0 variables only; later phases extend the schema (Clerk, Neon, Stripe, …).

- [ ] **Step 1: Write failing tests** `env.test.ts`:
  - valid source `{ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://example.com" }` → returns object with those values.
  - missing `NEXT_PUBLIC_SITE_URL` → throws `EnvError` whose `variables` equals `["NEXT_PUBLIC_SITE_URL"]` and whose `message` contains `NEXT_PUBLIC_SITE_URL`.
  - `NEXT_PUBLIC_SITE_URL: "not a url"` → throws `EnvError` naming it.
- [ ] **Step 2:** Run `pnpm test` → Expected: FAIL.
- [ ] **Step 3:** Implement with Zod; `.env.example` documents every variable with a one-line comment; local default `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.
- [ ] **Step 4:** Run `pnpm test`, then `$env:NEXT_PUBLIC_SITE_URL=""; pnpm build` → Expected: tests PASS; build FAILS with a message naming `NEXT_PUBLIC_SITE_URL`. Restore the variable and `pnpm build` → PASS.
- [ ] **Step 5: Commit** — `feat: validate environment variables at build time`

### Task 7: Health endpoint

**Files:**
- Create: `src/app/api/health/route.ts`, `tests/unit/health.test.ts`, `tests/e2e/health.spec.ts`

**Interfaces:**
- Consumes: `env` from Task 6.
- Produces: `GET /api/health` → `200`, JSON `{ status: "ok", commit: string }` where `commit = env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local"`; header `Cache-Control: no-store`. Path is outside locale routing (middleware matcher excludes `/api`).

- [ ] **Step 1: Write failing tests** — unit: calling the exported `GET()` returns status 200 and body `{ status: "ok", commit: "local" }` when the SHA is unset; E2E: `request.get("/api/health")` is 200 with `status: "ok"`.
- [ ] **Step 2:** Run tests → FAIL.
- [ ] **Step 3:** Implement the route.
- [ ] **Step 4:** Run `pnpm test && pnpm test:e2e` → PASS.
- [ ] **Step 5: Commit** — `feat: add health endpoint`

### Task 8: GitHub Actions CI

**Files:**
- Create: `.github/workflows/ci.yml`, `.github/pull_request_template.md`

**Interfaces:**
- Workflow `ci` on `pull_request` and `push` to `main`; one job `quality` on `ubuntu-latest`: checkout → pnpm (version from `packageManager` field) → Node from `.nvmrc` with pnpm cache → `pnpm install --frozen-lockfile` → `git check-ignore -q .env.local .env` (Review Focus 5) → `pnpm lint` → `pnpm format:check` → `pnpm typecheck` → `pnpm test` → `pnpm exec playwright install --with-deps chromium` → `pnpm test:e2e` (builds and starts the app) → upload `playwright-report/` on failure. Job env: `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.
- PR template sections: What / Why / How to test (preview link) / Screenshots (360 px + desktop) / Checklist (PRODUCT_SPEC §16).

- [ ] **Step 1:** Write the workflow and template.
- [ ] **Step 2: Verify locally** — `pnpm check && pnpm test:e2e` → all green.
- [ ] **Step 3: Commit** — `ci: add GitHub Actions quality workflow and PR template`
- [ ] **Step 4 (after founder's go):** push branch, open PR → Expected: `ci / quality` check green on GitHub.

### Task 9: Vercel project (EU) and previews

**Files:**
- Create: `vercel.json`, `docs/guides/vercel-setup.it.md`

**Interfaces:**
- `vercel.json`: `{ "regions": ["fra1"] }`.
- Guide (Italian, step-by-step for the founder): import the GitHub repo in Vercel, framework auto-detected, set `NEXT_PUBLIC_SITE_URL` for Preview and Production (per current Vercel docs on system env vars), confirm Hobby plan for now (Pro at Phase 1 go-live, D15), enable GitHub push protection in repo settings.

- [ ] **Step 1:** Write `vercel.json` and the guide (verify every click-path against current Vercel/GitHub docs).
- [ ] **Step 2: Commit** — `chore: configure Vercel region and add setup guide`
- [ ] **Step 3 (founder):** follow the guide.
- [ ] **Step 4: Verify** — on the PR's Vercel preview: `/it` shows "in arrivo", `/api/health` returns the short commit SHA of the PR head.

### Task 10: Project memory and docs

**Files:**
- Create: `CLAUDE.md`, `README.md`

**Interfaces:**
- `CLAUDE.md` (English): project one-liner; links to kickoff, `DECISIONS.md`, `PRODUCT_SPEC.md`, `ARCHITECTURE.md`, `PLAN.md`; non-negotiable principles (PRODUCT_SPEC §4); golden rules (founder approves every PR, no spending/prod deploy/destructive ops without OK, no secrets, verify docs before using a library/API); conventions (language rules, Conventional Commits, brand only in `brand.ts`, text only in `messages/`, env only via `src/env.ts`); commands (`pnpm dev`, `pnpm check`, `pnpm test:e2e`, `pnpm build`); Italian translations of spec docs must be kept in sync.
- `README.md`: what the project is, prerequisites (Node LTS, pnpm), setup (`pnpm install`, copy `.env.example` → `.env.local`), commands, links to docs.

- [ ] **Step 1:** Write both files.
- [ ] **Step 2: Verify** — `pnpm format:check` passes; every link in both files resolves to an existing path (`Test-Path` on each).
- [ ] **Step 3: Commit** — `docs: add CLAUDE.md and README`

---

## Phase 0 exit (check-in with founder)
- PR `chore/phase-0-foundations` green on CI, Vercel preview working, reviewed with `superpowers:requesting-code-review`, verified with `superpowers:verification-before-completion`.
- Check-in message: what was done, preview link, recurring cost (€0), next step = Phase 1 detailed plan (starts with brand directions, D10), open questions.
