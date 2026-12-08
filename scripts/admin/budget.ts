// Operator CLI for the monthly AI/Places budget ceiling. Uses the app's own database
// wiring (getDb): Neon with DATABASE_URL, otherwise the local PGlite database in
// .tmp/pglite (stop `pnpm dev` first: PGlite allows one process at a time).
//
//   pnpm admin:budget show
//   pnpm admin:budget set-ceiling <eur>
//
// The ceiling changes only on a founder decision, recorded in docs/DECISIONS.md.
import { logError } from "@/server/log";

const USAGE = `Usage:
  pnpm admin:budget show                 prints the current month: spend, ceiling, level
  pnpm admin:budget set-ceiling <eur>    sets the ceiling (a positive number of euros) for this
                                         month and the following ones; record the founder decision
                                         in docs/DECISIONS.md`;

// Set once the database is open.
let closeDb: () => Promise<void> = async () => {};

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(1);
}

async function main(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  if (command !== "show" && command !== "set-ceiling") {
    fail(command ? `Unknown command: ${command}` : "Missing command.");
  }

  let ceiling = 0;
  if (command === "set-ceiling") {
    const raw = rest[0] ?? "";
    ceiling = /^\d+(\.\d{1,2})?$/.test(raw) ? Number(raw) : Number.NaN;
    if (rest.length !== 1 || !Number.isFinite(ceiling) || ceiling <= 0) {
      fail(
        "set-ceiling needs one positive amount in euros, e.g. 150 or 99.50.",
      );
    }
  } else if (rest.length > 0) {
    fail("show takes no arguments.");
  }

  // The environment and the database load only after the arguments are valid.
  const { getDb } = await import("@/server/db/client");
  const { getBudget, setCeiling } = await import("@/server/budget/service");
  const db = await getDb();
  closeDb = async () => {
    const client = (db as { $client?: { close?: () => Promise<void> } })
      .$client;
    await client?.close?.();
  };
  const now = new Date();

  if (command === "set-ceiling") {
    await setCeiling(ceiling, now, db);
    console.log(`Ceiling set to ${ceiling.toFixed(2)} EUR.`);
  }
  const budget = await getBudget(now, db);
  const pct = ((budget.spentEur / budget.ceilingEur) * 100).toFixed(1);
  console.log(
    [
      `Month:    ${budget.month} (UTC)`,
      `Spent:    ${budget.spentEur.toFixed(2)} EUR (${pct}% of the ceiling)`,
      `Ceiling:  ${budget.ceilingEur.toFixed(2)} EUR`,
      `Level:    ${budget.level}`,
      `Alerted:  ${budget.alertedLevel}`,
    ].join("\n"),
  );
}

main(process.argv.slice(2))
  .then(async () => {
    await closeDb();
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    logError("admin:budget", "failed", error);
    await closeDb().catch(() => {});
    process.exit(1);
  });
