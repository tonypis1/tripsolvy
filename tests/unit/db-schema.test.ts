import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { waitlist, waitlistSuppressions } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const row = (email: string) => ({
  email,
  locale: "en" as const,
  tokenHash: "a".repeat(64),
  tokenExpiresAt: new Date("2026-12-06T00:00:00Z"),
  consentTextVersion: "2026-12-04",
});

// Drizzle wraps driver errors; the Postgres error (with its SQLSTATE code) is the cause.
async function pgErrorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause;
    return cause?.code ?? (error as { code?: string }).code ?? "unknown";
  }
  return "no error";
}

const UNIQUE_VIOLATION = "23505";

describe("database schema", () => {
  let db: Db;

  beforeEach(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterEach(async () => {
    await closeTestDb(db);
  });

  it("applies defaults when a waitlist row is inserted", async () => {
    const [inserted] = await db
      .insert(waitlist)
      .values(row("anna@example.com"))
      .returning();

    expect(inserted?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(inserted?.sends24h).toBe(0);
    expect(inserted?.createdAt).toBeInstanceOf(Date);
    expect(inserted?.confirmedAt).toBeNull();
    expect(inserted?.nextCity).toBeNull();
  });

  it("rejects two waitlist rows with the same email", async () => {
    await db.insert(waitlist).values(row("anna@example.com"));

    const code = await pgErrorCode(
      db.insert(waitlist).values(row("anna@example.com")),
    );
    expect(code).toBe(UNIQUE_VIOLATION);
  });

  it("rejects a duplicate suppression hash", async () => {
    const emailHash = "b".repeat(64);
    await db.insert(waitlistSuppressions).values({ emailHash });

    const code = await pgErrorCode(
      db.insert(waitlistSuppressions).values({ emailHash }),
    );
    expect(code).toBe(UNIQUE_VIOLATION);
  });

  it("rejects an email that is not lower-cased", async () => {
    const code = await pgErrorCode(
      db.insert(waitlist).values(row("Anna@Example.com")),
    );
    expect(code).toBe("23514"); // check_violation
  });

  it("rejects a locale outside en/it", async () => {
    const code = await pgErrorCode(
      db
        .insert(waitlist)
        .values({ ...row("anna@example.com"), locale: "fr" as "en" }),
    );
    expect(code).toBe("23514"); // check_violation
  });
});
