// Operator CLI for beta invites. Prints links to this terminal only: it never sends
// email. Uses the app's own database wiring (getDb): Neon with DATABASE_URL, otherwise
// the local PGlite database in .tmp/pglite (stop `pnpm dev` first: PGlite allows one
// process at a time).
//
//   pnpm admin:invites create --emails a@x.com,b@y.com
//   pnpm admin:invites revoke --code <code or 64-hex code hash>
//   pnpm admin:invites list
import { parseArgs } from "node:util";
import { hashInviteCode, normalizeInviteCode } from "@/server/invites/codes";
import { createInviteRepository } from "@/server/invites/repository";
import { createInvites, revokeInvite } from "@/server/invites/service";
import { logError } from "@/server/log";

const USAGE = `Usage:
  pnpm admin:invites create --emails a@x.com,b@y.com   one invite per confirmed waitlist address; prints the links
  pnpm admin:invites revoke --code <code|code hash>    revokes an invite; if it was already redeemed, that user
                                                       loses access for good (one invite per user: they cannot
                                                       redeem another)
  pnpm admin:invites list                              lists invites and their state`;

const HASH = /^[0-9a-f]{64}$/;

// Set once the database is open (see openRepo).
let closeDb: () => Promise<void> = async () => {};

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(1);
}

async function main(argv: string[]): Promise<void> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { emails: { type: "string" }, code: { type: "string" } },
    });
  } catch {
    fail("Unknown or malformed option.");
  }
  const { positionals, values } = parsed;
  const [command] = positionals;
  // The environment and the database load only after the arguments are valid, so a
  // wrong command prints the usage even without a configured environment.
  const openRepo = async () => {
    const { getDb } = await import("@/server/db/client");
    const db = await getDb();
    // Local PGlite must be closed before exit, or its data folder can be left broken.
    closeDb = async () => {
      const client = (db as { $client?: { close?: () => Promise<void> } })
        .$client;
      await client?.close?.();
    };
    return createInviteRepository(db);
  };

  if (command === "create") {
    const emails = (values.emails ?? "")
      .split(",")
      .map((email) => email.trim())
      .filter(Boolean);
    if (emails.length === 0) fail("create needs --emails.");
    const { getSiteUrl } = await import("@/lib/site-url");
    const created = await createInvites(emails, {
      repo: await openRepo(),
      baseUrl: getSiteUrl(),
    });
    for (const { email, link } of created) console.log(`${email}\t${link}`);
    const skipped = new Set(emails.map((e) => e.toLowerCase()));
    for (const { email } of created) skipped.delete(email);
    if (skipped.size > 0) {
      console.log(
        `Skipped ${skipped.size} address(es): not on the waitlist or not confirmed.`,
      );
    }
    return;
  }

  if (command === "revoke") {
    const raw = values.code?.trim() ?? "";
    const code = normalizeInviteCode(raw);
    const codeHash = HASH.test(raw) ? raw : code ? hashInviteCode(code) : null;
    if (!codeHash)
      fail("revoke needs --code with an invite code or code hash.");
    const revoked = await revokeInvite(codeHash, { repo: await openRepo() });
    console.log(revoked ? "Revoked." : "No unrevoked invite with that code.");
    return;
  }

  if (command === "list") {
    const invites = await (await openRepo()).listInvites();
    if (invites.length === 0) console.log("No invites yet.");
    for (const invite of invites) {
      console.log(
        [
          invite.createdAt.toISOString(),
          invite.state.padEnd(8),
          invite.codeHash,
          invite.email ?? "-",
        ].join("\t"),
      );
    }
    return;
  }

  fail(command ? `Unknown command: ${command}` : "Missing command.");
}

main(process.argv.slice(2))
  .then(async () => {
    await closeDb();
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    logError("admin:invites", "failed", error);
    await closeDb().catch(() => {});
    process.exit(1);
  });
