import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { serverEnv } from "@/env/server";
import * as schema from "./schema";
import type { Db } from "./types";

export type { Db } from "./types";

let db: Db | undefined;

/**
 * Lazily creates the Neon (HTTP) database client. Nothing connects at import or build
 * time; the first call throws if `DATABASE_URL` is not configured.
 */
export function getDb(): Db {
  if (db) return db;
  const url = serverEnv.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set: the database is unavailable. Set it in .env.local (see .env.example).",
    );
  }
  db = drizzle({ client: neon(url), schema });
  return db;
}
