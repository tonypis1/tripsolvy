import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/db/types";

const migrationsFolder = fileURLToPath(
  new URL("../../drizzle", import.meta.url),
);

/**
 * Hook timeout for `createTestDb()`: booting the WASM Postgres can exceed Vitest's
 * 10 s default when many test files start in parallel.
 */
export const PGLITE_START_TIMEOUT_MS = 60_000;

/** Fresh in-memory Postgres (PGlite) with the committed migrations applied. No network. */
export async function createTestDb(): Promise<Db> {
  const db = drizzle({ client: new PGlite(), schema });
  await migrate(db, { migrationsFolder });
  return db;
}

/** Frees the PGlite instance behind a `createTestDb()` handle. */
export async function closeTestDb(db: Db): Promise<void> {
  await (db as unknown as { $client: PGlite }).$client.close();
}
