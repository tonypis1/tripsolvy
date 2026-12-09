# TripSolvy

TripSolvy is a travel web app that gives travellers one clear answer, plus one plan B, instead of a list of options. This repository currently contains the Phase 0 foundations: Next.js app shell, English and Italian routing, environment validation, a health endpoint, tests and CI.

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
