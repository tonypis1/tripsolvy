import "server-only";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { serverEnv } from "@/env/server";
import { createLocalDb } from "./local";
import * as schema from "./schema";
import type { Db } from "./types";

export type { Db } from "./types";

let db: Promise<Db> | undefined;

/**
 * Lazily creates the database client. Nothing connects at import or build time.
 *
 * - `DATABASE_URL` set: Neon over HTTP (production and previews, always).
 * - On Vercel (`VERCEL` or `VERCEL_ENV` set) without `DATABASE_URL`: throws.
 * - Otherwise (local dev, e2e): a PGlite database in `.tmp/pglite`, migrations
 *   applied on first use. No network, no Neon.
 */
export function getDb(): Promise<Db> {
  db ??= createDb().catch((error: unknown) => {
    db = undefined;
    throw error;
  });
  return db;
}

async function createDb(): Promise<Db> {
  const url = serverEnv.DATABASE_URL;
  if (url) return drizzle({ client: neon(url), schema });
  if (serverEnv.VERCEL || serverEnv.VERCEL_ENV) {
    throw new Error(
      "DATABASE_URL is not set: the database is unavailable. Set it in the Vercel project (Neon integration).",
    );
  }
  return localDb();
}

// One PGlite instance per process, shared through globalThis: Next loads this module
// more than once (route handlers and pages are bundled separately), and two PGlite
// instances on one data folder neither see each other's writes nor survive it (the
// folder ends up unreadable).
const LOCAL_DB = Symbol.for("app.localPglite");

function localDb(): Promise<Db> {
  const holder = globalThis as { [LOCAL_DB]?: Promise<Db> };
  holder[LOCAL_DB] ??= createLocalDb(
    path.join(process.cwd(), ".tmp", "pglite"),
  ).catch((error: unknown) => {
    holder[LOCAL_DB] = undefined;
    throw error;
  });
  return holder[LOCAL_DB];
}
