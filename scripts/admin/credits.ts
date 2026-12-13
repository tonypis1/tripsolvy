// Operator CLI for free credits (spec §9.4): adds or takes Now / Check credits for one
// beta user. Paid credits (Check Pack, passes) are never touched. Uses the app's own
// database wiring (getDb): Neon with DATABASE_URL, otherwise the local PGlite database
// in .tmp/pglite (stop `pnpm dev` first: PGlite allows one process at a time).
//
//   pnpm admin:credits grant  --user <user id or Clerk id> --kind now|check --amount <n>
//   pnpm admin:credits revoke --user <user id or Clerk id> --kind now|check --amount <n>
import { logError } from "@/server/log";

const USAGE = `Usage:
  pnpm admin:credits grant  --user <id> --kind now|check --amount <n>   adds n free credits
  pnpm admin:credits revoke --user <id> --kind now|check --amount <n>   takes up to n free credits

  <id> is the app user id (uuid) or the Clerk user id (user_…).`;

// Set once the database is open.
let closeDb: () => Promise<void> = async () => {};

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(1);
}

function parseFlags(rest: string[]): Record<string, string> {
  const flags: Record<string, string> = {};
  for (let i = 0; i < rest.length; i += 2) {
    const name = rest[i];
    const value = rest[i + 1];
    if (!name?.startsWith("--") || value === undefined) {
      fail(`Unexpected argument: ${name ?? ""}`);
    }
    flags[name.slice(2)] = value;
  }
  return flags;
}

async function main(argv: string[]): Promise<void> {
  const [action, ...rest] = argv;
  if (action !== "grant" && action !== "revoke") {
    fail(action ? `Unknown command: ${action}` : "Missing command.");
  }
  const flags = parseFlags(rest);
  const unknown = Object.keys(flags).filter(
    (flag) => !["user", "kind", "amount"].includes(flag),
  );
  if (unknown.length > 0) fail(`Unknown flag: --${unknown[0]}`);
  const user = flags.user ?? "";
  const kind = flags.kind;
  const amount = /^\d+$/.test(flags.amount ?? "") ? Number(flags.amount) : 0;
  if (!user) fail("--user is required.");
  if (kind !== "now" && kind !== "check") fail("--kind must be now or check.");
  if (amount < 1 || amount > 100)
    fail("--amount must be a whole number, 1 to 100.");

  // The environment and the database load only after the arguments are valid.
  const { sql } = await import("drizzle-orm");
  const { getDb } = await import("@/server/db/client");
  const { adjustCredits } = await import("@/server/billing/entitlements");
  const db = await getDb();
  closeDb = async () => {
    const client = (db as { $client?: { close?: () => Promise<void> } })
      .$client;
    await client?.close?.();
  };

  const found = (await db.execute(sql`
    select id from users where id::text = ${user} or clerk_user_id = ${user} limit 1
  `)) as unknown as { rows: { id: string }[] };
  const userId = found.rows[0]?.id;
  if (!userId) fail(`No user found for ${user}.`);

  const changed = await adjustCredits(userId, action, kind, amount, {
    db,
    now: () => new Date(),
  });
  console.log(
    action === "grant"
      ? `Granted ${changed} free ${kind} credit(s) to ${userId}.`
      : `Took ${changed} free ${kind} credit(s) from ${userId} (asked for ${amount}).`,
  );
}

main(process.argv.slice(2))
  .then(async () => {
    await closeDb();
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    logError("admin:credits", "failed", error);
    await closeDb().catch(() => {});
    process.exit(1);
  });
