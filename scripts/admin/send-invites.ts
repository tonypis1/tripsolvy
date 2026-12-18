// Operator CLI: creates beta invites and emails them (Task 25). The logic and its rules
// (who is emailed, the confirmation, what happens on a failure or a second run) live in
// src/server/admin/send-invites.ts. Uses the app's own database wiring (getDb) and
// mailer (EMAIL_TRANSPORT, RESEND_API_KEY): Neon with DATABASE_URL, otherwise the local
// PGlite database in .tmp/pglite (stop `pnpm dev` first).
//
//   pnpm admin:send-invites --emails a@x.com,b@y.com --dry-run
//   pnpm admin:send-invites --emails a@x.com,b@y.com --confirm 2
//
// For the real beta, the production values (DATABASE_URL of the production Neon branch,
// RESEND_API_KEY, EMAIL_TRANSPORT=resend, NEXT_PUBLIC_SITE_URL=https://tripsolvy.com) go
// in `.env.invites.local` (git-ignored, filled in by the founder): it is read after
// `.env.local` and wins over it. The run prints the database host first.
//
// Claude runs the real send only after the founder's explicit OK on that exact list.
import { setTimeout as sleep } from "node:timers/promises";
import {
  parseSendInvitesArgs,
  runSendInvites,
  SEND_INVITES_USAGE,
} from "@/server/admin/send-invites";
import { logError } from "@/server/log";

// Set once the database is open.
let closeDb: () => Promise<void> = async () => {};

async function main(argv: string[]): Promise<number> {
  const parsed = parseSendInvitesArgs(argv);
  if (!parsed.ok) {
    console.error(`${parsed.message}\n\n${SEND_INVITES_USAGE}`);
    return 1;
  }

  // The environment and the database load only after the arguments are valid.
  const { getDb } = await import("@/server/db/client");
  const { createInviteRepository } =
    await import("@/server/invites/repository");
  const { getSiteUrl } = await import("@/lib/site-url");
  const { serverEnv } = await import("@/env/server");
  // Which database this run reads and writes (host only, never the credentials).
  let dbHost = "local PGlite (.tmp/pglite)";
  if (serverEnv.DATABASE_URL) {
    try {
      dbHost = new URL(serverEnv.DATABASE_URL).hostname;
    } catch {
      dbHost = "DATABASE_URL (unreadable host)";
    }
  }
  console.log(`Database: ${dbHost}`);
  const db = await getDb();
  // Local PGlite must be closed before exit, or its data folder can be left broken.
  closeDb = async () => {
    const client = (db as { $client?: { close?: () => Promise<void> } })
      .$client;
    await client?.close?.();
  };

  return runSendInvites(parsed.options, {
    repo: createInviteRepository(db),
    baseUrl: getSiteUrl().replace(/\/$/, ""),
    transport: serverEnv.EMAIL_TRANSPORT,
    getMailer: async () => {
      const { createMailer } = await import("@/server/email/mailer");
      return createMailer(serverEnv);
    },
    out: (line) => console.log(line),
    pause: async (ms) => {
      await sleep(ms);
    },
  });
}

main(process.argv.slice(2))
  .then(async (code) => {
    await closeDb();
    process.exit(code);
  })
  .catch(async (error: unknown) => {
    logError("admin:send-invites", "failed", error);
    await closeDb().catch(() => {});
    process.exit(1);
  });
