import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/**
 * Driver-agnostic database handle: the Neon HTTP driver in the app (`getDb()`) and
 * PGlite in tests (`createTestDb()`) both satisfy it, so repositories accept either.
 *
 * Production uses Neon over HTTP, which does not support interactive transactions:
 * do not call `db.transaction()` in app code. Express multi-step writes as a single
 * statement (CTE, `on conflict`) instead.
 */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
