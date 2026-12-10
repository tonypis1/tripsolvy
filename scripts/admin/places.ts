// Operator CLI for the local OpenStreetMap copy of the launch cities (D42). Uses the
// app's own database wiring (getDb): Neon with DATABASE_URL, otherwise the local
// PGlite database in .tmp/pglite (stop `pnpm dev` first: PGlite allows one process at
// a time). `refresh` downloads from the public Overpass servers (OVERPASS_URL first).
//
//   pnpm admin:places refresh [--city rome]
//   pnpm admin:places stats
import { parseArgs } from "node:util";
import { LAUNCH_CITY_CODES, type LaunchCityCode } from "@/config/cities";
import { logError } from "@/server/log";

const USAGE = `Usage:
  pnpm admin:places refresh [--city <city>]   downloads and stores the places of one launch city
                                              (${LAUNCH_CITY_CODES.join(", ")}), or of all five
                                              without --city; a failed city keeps its old rows
  pnpm admin:places stats                     prints the rows and the last refresh per city`;

// Set once the database is open.
let closeDb: () => Promise<void> = async () => {};

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(1);
}

const isLaunchCity = (value: string): value is LaunchCityCode =>
  (LAUNCH_CITY_CODES as readonly string[]).includes(value);

async function main(argv: string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { city: { type: "string" } },
    });
  } catch {
    fail("Unknown or malformed option.");
  }
  const { positionals, values } = parsed;
  const [command, ...rest] = positionals;
  if (command !== "refresh" && command !== "stats") {
    fail(command ? `Unknown command: ${command}` : "Missing command.");
  }
  if (rest.length > 0) fail("Too many arguments.");
  if (command === "stats" && values.city !== undefined) {
    fail("stats takes no options.");
  }
  let cities: readonly LaunchCityCode[] = LAUNCH_CITY_CODES;
  if (values.city !== undefined) {
    if (!isLaunchCity(values.city)) fail(`Unknown city: ${values.city}`);
    cities = [values.city];
  }

  // The environment and the database load only after the arguments are valid.
  const { getDb } = await import("@/server/db/client");
  const { serverEnv } = await import("@/env/server");
  const { overpassEndpoints } = await import("@/server/places/overpass");
  const { refreshCity } = await import("@/server/places/refresh");
  const { cityRefreshStats } = await import("@/server/places/store");
  const db = await getDb();
  closeDb = async () => {
    const client = (db as { $client?: { close?: () => Promise<void> } })
      .$client;
    await client?.close?.();
  };

  if (command === "stats") {
    for (const entry of await cityRefreshStats(db)) {
      const last = entry.lastRefreshedAt?.toISOString() ?? "never";
      console.log(
        `${entry.city.padEnd(10)} ${String(entry.rows).padStart(7)} rows   last refresh: ${last}`,
      );
    }
    return 0;
  }

  const urls = overpassEndpoints(serverEnv.OVERPASS_URL);
  let failed = 0;
  for (const city of cities) {
    console.log(`${city}: refreshing…`);
    try {
      const { upserted, deleted } = await refreshCity(city, { db, urls });
      console.log(`${city}: ${upserted} upserted, ${deleted} deleted`);
    } catch (error) {
      failed += 1;
      logError("admin:places", `${city} refresh failed, old rows kept`, error);
    }
  }
  return failed > 0 ? 1 : 0;
}

main(process.argv.slice(2))
  .then(async (code) => {
    await closeDb();
    process.exit(code);
  })
  .catch(async (error: unknown) => {
    logError("admin:places", "failed", error);
    await closeDb().catch(() => {});
    process.exit(1);
  });
