# TripSolvy

TripSolvy is a travel web app that gives travellers one clear answer, plus one plan B, instead of a list of options. This repository currently contains the Phase 0 foundations: Next.js app shell, English and Italian routing, environment validation, a health endpoint, tests and CI.

## Prerequisites

- Node.js 26 (see `.nvmrc`)
- pnpm 12 (`corepack enable` or `npm i -g pnpm`)

## Setup

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open http://localhost:3000 (redirects to the default locale).

## Commands

| Command         | What it does                                 |
| --------------- | -------------------------------------------- |
| `pnpm dev`      | Start the dev server                         |
| `pnpm build`    | Production build                             |
| `pnpm check`    | Lint, format check, typecheck and unit tests |
| `pnpm test`     | Unit tests (Vitest)                          |
| `pnpm test:e2e` | End-to-end tests (Playwright)                |

## Documentation

- [Product specification](docs/PRODUCT_SPEC.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Plan](docs/PLAN.md)
- [Decision log](docs/DECISIONS.md)
- [Project conventions for AI sessions](CLAUDE.md)

Italian translations of the spec documents are available as `docs/*.it.md`.
