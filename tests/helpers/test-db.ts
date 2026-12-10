import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { FREE_TIER } from "@/config/pricing";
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

/**
 * Grants the free tier to a user, as an invite redemption does (ensureUser alone grants
 * nothing): for tests that need a signed-in, admitted user with credits.
 */
export async function grantFreeTier(db: Db, userId: string): Promise<void> {
  await db.insert(schema.entitlements).values({
    userId,
    kind: "free",
    creditsNow: FREE_TIER.now,
    creditsCheck: FREE_TIER.check,
    // A fixed past instant, not now(): the tests run on a fixed clock, and a grant
    // stamped with the real time would start "after" it and never be live.
    startsAt: new Date("2020-01-01T00:00:00Z"),
  });
}
