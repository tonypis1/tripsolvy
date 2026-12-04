import { sql } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

const env: Record<string, string | undefined> = {};
vi.mock("@/env/server", () => ({ serverEnv: env }));

const createLocalDb = vi.fn(async () => ({ local: true }));
vi.mock("@/server/db/local", () => ({ createLocalDb }));

describe("getDb", () => {
  afterEach(() => {
    for (const key of Object.keys(env)) delete env[key];
    createLocalDb.mockClear();
    vi.resetModules();
  });

  it("throws a clear error on Vercel when DATABASE_URL is missing", async () => {
    env.VERCEL = "1";
    const { getDb } = await import("@/server/db/client");
    await expect(getDb()).rejects.toThrow(/DATABASE_URL is not set/);
    expect(createLocalDb).not.toHaveBeenCalled();
  });

  it("throws when any VERCEL_ENV is set without DATABASE_URL", async () => {
    env.VERCEL_ENV = "preview";
    const { getDb } = await import("@/server/db/client");
    await expect(getDb()).rejects.toThrow(/DATABASE_URL is not set/);
    expect(createLocalDb).not.toHaveBeenCalled();
  });

  it("uses the local PGlite database off Vercel without DATABASE_URL, once", async () => {
    const { getDb } = await import("@/server/db/client");
    const first = await getDb();
    expect(first).toEqual({ local: true });
    expect(await getDb()).toBe(first);
    expect(createLocalDb).toHaveBeenCalledTimes(1);
  });

  it("uses Neon when DATABASE_URL is set (no connection at creation)", async () => {
    env.DATABASE_URL = "postgresql://user:pass@example.invalid/db";
    const { getDb } = await import("@/server/db/client");
    const db = await getDb();
    expect(db).toBeDefined();
    expect(createLocalDb).not.toHaveBeenCalled();
  });
});

describe("createLocalDb", () => {
  it("opens an in-memory PGlite database with the migrations applied", async () => {
    vi.doUnmock("@/server/db/local");
    vi.resetModules();
    const { createLocalDb: real } = await import("@/server/db/local");
    const db = await real();
    const result = await db.execute(
      sql`select count(*)::int as n from waitlist`,
    );
    expect((result as unknown as { rows: { n: number }[] }).rows[0]!.n).toBe(0);
  }, 60_000);

  it("creates missing parent folders for an on-disk database (fresh checkout / CI)", async () => {
    vi.doUnmock("@/server/db/local");
    vi.resetModules();
    const { mkdtemp, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const root = await mkdtemp(join(tmpdir(), "ts-pglite-"));
    try {
      const { createLocalDb: real } = await import("@/server/db/local");
      const db = await real(join(root, "missing", "pglite"));
      const result = await db.execute(
        sql`select count(*)::int as n from waitlist`,
      );
      expect((result as unknown as { rows: { n: number }[] }).rows[0]!.n).toBe(
        0,
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);
});
