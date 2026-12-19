# TripSolvy

TripSolvy is a travel web app that gives travellers one clear answer, plus one plan B, instead of a list of options. This repository contains the public site with its waitlist (Phase 1, live on `tripsolvy.com`) and the invite-only closed beta app (Phase 2: Now, Check, history, test-mode Stripe), in English and Italian.

## Prerequisites

- Node.js 26 (see `.nvmrc`)
- pnpm 12 (`npm i -g pnpm@12.25.1`)

## Setup

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open http://localhost:3000 (redirects to the default locale).

## Commands

| Command            | What it does                                 |
| ------------------ | -------------------------------------------- |
| `pnpm dev`         | Start the dev server                         |
| `pnpm build`       | Production build                             |
| `pnpm check`       | Lint, format check, typecheck and unit tests |
| `pnpm test`        | Unit tests (Vitest)                          |
| `pnpm test:e2e`    | End-to-end tests (Playwright)                |
| `pnpm db:generate` | Generate a SQL migration from the schema     |
| `pnpm db:migrate`  | Apply pending migrations to `DATABASE_URL`   |

## Admin scripts

Operator commands for the closed beta. They use the app's own database wiring: Neon with `DATABASE_URL`, otherwise the local PGlite database in `.tmp/pglite` (stop `pnpm dev` first). They read `.env.local`.

| Command                                                                       | What it does                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm admin:send-notice --dry-run`                                            | Lists who would get the one-off beta notice (D45): every confirmed waitlist address that has not had it, with their language. Writes nothing, sends nothing.                                                                                                                       |
| `pnpm admin:send-notice --confirm <n>`                                        | Sends the notice (beta opening, updated legal texts with links). Refuses unless `<n>` equals the number of recipients; each address gets it once; the first failed email stops the run. Needs migration 0008.                                                                      |
| `pnpm admin:send-invites --emails a,b --dry-run`                              | Lists who would get an invite email: confirmed waitlist addresses holding no invite yet, with their language. Writes nothing, sends nothing.                                                                                                                                       |
| `pnpm admin:send-invites --emails a,b --confirm <n>`                          | Creates the invites and emails them. Refuses unless `<n>` equals the number of recipients. A rerun skips everyone already invited; the first failed email stops the run and removes that person's unsent invite. Also reads `.env.invites.local` (production values, git-ignored). |
| `pnpm admin:invites create --emails a,b`                                      | Creates invites and prints the links (never emails them).                                                                                                                                                                                                                          |
| `pnpm admin:invites revoke --code <code>`                                     | Revokes an invite. A redeemed one locks that user out for good.                                                                                                                                                                                                                    |
| `pnpm admin:invites list`                                                     | Lists invites and their state.                                                                                                                                                                                                                                                     |
| `pnpm admin:stats --since YYYY-MM-DD`                                         | Beta numbers by day (counts only) and the month's spend.                                                                                                                                                                                                                           |
| `pnpm admin:budget show` / `set-ceiling <eur>`                                | See below.                                                                                                                                                                                                                                                                         |
| `pnpm admin:places refresh` / `stats`                                         | See below.                                                                                                                                                                                                                                                                         |
| `pnpm admin:credits grant\|revoke --user <id> --kind now\|check --amount <n>` | Adds or takes free credits for one user.                                                                                                                                                                                                                                           |
| `pnpm admin:stripe-setup`                                                     | Creates the three beta products and prices in the Stripe test account (idempotent; refuses live keys).                                                                                                                                                                             |

The launch steps, in Italian for the founder, are in [`docs/guides/beta-launch.it.md`](docs/guides/beta-launch.it.md). Real invites go out only after the founder's explicit OK on the exact list.

## Budget ceiling

AI and Places spend is capped at EUR 150 per calendar month (UTC), stored in `budget_state.ceiling_eur`. The founder gets one alert email per level per month (50%, 80%, 100%, 120%); from 100% free and anonymous requests are refused, from 120% all of them. The ceiling changes only on a founder decision, recorded in `docs/DECISIONS.md`:

```
pnpm admin:budget show
pnpm admin:budget set-ceiling <eur>
```

Alerts go to `FOUNDER_ALERT_EMAIL` (default: the support address).

## OpenStreetMap places

Now reads the places of the five launch cities from a local copy of OpenStreetMap in the `osm_places` table (D42), so a slow or failing Overpass server never delays a request. Places outside the launch cities are fetched live from Overpass. The daily cron `/api/cron/places-refresh` (03:30 UTC) refreshes one city per run, the one refreshed least recently; a failed refresh keeps the old rows and the same city is retried the next day. To fill or inspect the copy by hand:

```
pnpm admin:places refresh [--city rome]
pnpm admin:places stats
```

Without `--city`, `refresh` does all five cities. It downloads from the public Overpass servers (`OVERPASS_URL` first, then the fallbacks). Data © OpenStreetMap contributors (ODbL); the attribution stays in the UI.

## Database migrations

The schema lives in `src/server/db/schema.ts` (Drizzle ORM, Postgres on Neon in the EU). Migrations are SQL files in `drizzle/` and are committed.

1. Change `src/server/db/schema.ts`.
2. Run `pnpm db:generate` (offline, no database needed) and review the new file in `drizzle/`.
3. Unit tests apply every migration to an in-memory PGlite database, so `pnpm test` checks them with no network or secrets.
4. Locally (`pnpm dev`, `pnpm start`, e2e), when `DATABASE_URL` is unset and the app is not on Vercel, `getDb()` opens a PGlite database in `.tmp/pglite` (git-ignored) and applies the migrations itself. Delete that folder to start from an empty list. Previews and production always use Neon.
5. Applying migrations to Neon is a manual step done by the founder or controller. drizzle-kit does not read `.env.local`, so set the URL in the shell for that one command:
   - PowerShell: `$env:DATABASE_URL="<neon url>"; pnpm db:migrate`
   - macOS/Linux shell: `DATABASE_URL="<neon url>" pnpm db:migrate`

   Run it first on a Neon branch (for example the preview branch) and check the result before applying it to the production branch. Migrations never run automatically on deploy, and destructive migrations need explicit founder approval.

6. Migration `0004_osm_places` adds the `osm_places` table (additive). After applying it to a branch, run `pnpm admin:places refresh` once against that branch (with its `DATABASE_URL`), so the launch cities have places before the first cron run; until then Now falls back to live Overpass.

## Documentation

- [Product specification](docs/PRODUCT_SPEC.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Plan](docs/PLAN.md)
- [Decision log](docs/DECISIONS.md)
- [Project conventions for AI sessions](CLAUDE.md)

Italian translations of the spec documents are available as `docs/*.it.md`.
