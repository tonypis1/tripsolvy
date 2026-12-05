import "server-only";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import type * as PgliteModule from "@electric-sql/pglite";
import type * as DrizzlePglite from "drizzle-orm/pglite";
import type * as DrizzlePgliteMigrator from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";
import type { Db } from "./types";

// Local development and e2e only: getDb() calls this when DATABASE_URL is absent
// and the app is not running on Vercel. The imports below are resolved at runtime
// from node_modules and skipped by the bundler, so PGlite (a devDependency) never
// enters a build output or a Vercel function.
const load = <T>(specifier: string): Promise<T> =>
  import(/* webpackIgnore: true */ /* turbopackIgnore: true */ specifier);

/**
 * Opens a PGlite (WASM Postgres) database and applies the committed migrations.
 * `dataDir` persists it on disk (e.g. `.tmp/pglite`); omit it for in-memory.
 */
export async function createLocalDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await load<typeof PgliteModule>("@electric-sql/pglite");
  const { drizzle } = await load<typeof DrizzlePglite>("drizzle-orm/pglite");
  const { migrate } = await load<typeof DrizzlePgliteMigrator>(
    "drizzle-orm/pglite/migrator",
  );
  // PGlite does not create missing parent folders (fresh checkouts and CI have no .tmp/).
  if (dataDir) await mkdir(path.dirname(dataDir), { recursive: true });
  const db = drizzle({ client: new PGlite(dataDir), schema });
  await migrate(db, {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });
  return db as unknown as Db;
}
