// Operator CLI: emails the one-off beta notice (D45) to every confirmed waitlist address
// that has not had it yet. The logic and its rules (the confirmation, what happens on a
// failure or a second run) live in src/server/admin/send-notice.ts. Same wiring as
// admin:send-invites: Neon with DATABASE_URL, otherwise local PGlite in .tmp/pglite
// (stop `pnpm dev` first); production values go in `.env.invites.local`.
//
//   pnpm admin:send-notice --dry-run
//   pnpm admin:send-notice --confirm 12
//
// Needs migration 0008 (table waitlist_notices) on the database it runs against.
// Claude runs the real send only after the founder's explicit OK on that exact count.
import { setTimeout as sleep } from "node:timers/promises";
import {
  parseSendNoticeArgs,
  runSendNotice,
  SEND_NOTICE_USAGE,
} from "@/server/admin/send-notice";
import { logError } from "@/server/log";

// Set once the database is open.
let closeDb: () => Promise<void> = async () => {};

async function main(argv: string[]): Promise<number> {
  const parsed = parseSendNoticeArgs(argv);
  if (!parsed.ok) {
    console.error(`${parsed.message}\n\n${SEND_NOTICE_USAGE}`);
    return 1;
  }

  // The environment and the database load only after the arguments are valid.
  const { getDb } = await import("@/server/db/client");
  const { createNoticeRepository } = await import("@/server/waitlist/notices");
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

  return runSendNotice(parsed.options, {
    repo: createNoticeRepository(db),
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
    logError("admin:send-notice", "failed", error);
    await closeDb().catch(() => {});
    process.exit(1);
  });
