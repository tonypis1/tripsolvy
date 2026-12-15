// Operator CLI: the beta by day (UTC), straight from the database. Uses the app's own
// database wiring (getDb): Neon with DATABASE_URL, otherwise the local PGlite database
// in .tmp/pglite (stop `pnpm dev` first: PGlite allows one process at a time).
//
//   pnpm admin:stats --since 2026-12-01
//
// Prints counts only: no emails, names or identifiers.
import { logError } from "@/server/log";

const USAGE = `Usage:
  pnpm admin:stats --since YYYY-MM-DD    one line per day from that date to today (UTC):
                                         accounts, invites redeemed, Now/Check requests,
                                         refunds, thumbs up/down, paywall views, test
                                         purchases by product, spend; then the month's
                                         spend against the ceiling`;

// Set once the database is open.
let closeDb: () => Promise<void> = async () => {};

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(1);
}

/** The --since date, at most one year back and not in the future. */
function parseSince(argv: string[], now: Date): Date {
  const [flag, value, ...rest] = argv;
  if (flag !== "--since" || !value || rest.length > 0) {
    fail("Pass --since with a date.");
  }
  const since = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`)
    : new Date(Number.NaN);
  if (
    Number.isNaN(since.getTime()) ||
    since.toISOString().slice(0, 10) !== value
  ) {
    fail(`Not a date: ${value}`);
  }
  if (since > now) fail("--since is in the future.");
  if (now.getTime() - since.getTime() > 366 * 86_400_000) {
    fail("--since is more than a year back.");
  }
  return since;
}

async function main(argv: string[]): Promise<void> {
  const now = new Date();
  const since = parseSince(argv, now);

  // The environment and the database load only after the arguments are valid.
  const { getDb } = await import("@/server/db/client");
  const { formatBetaStats, loadBetaStats } =
    await import("@/server/admin/stats");
  const db = await getDb();
  closeDb = async () => {
    const client = (db as { $client?: { close?: () => Promise<void> } })
      .$client;
    await client?.close?.();
  };
  console.log(
    formatBetaStats(await loadBetaStats(since, { db, now: () => now })),
  );
}

main(process.argv.slice(2))
  .then(async () => {
    await closeDb();
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    logError("admin:stats", "failed", error);
    await closeDb().catch(() => {});
    process.exit(1);
  });
