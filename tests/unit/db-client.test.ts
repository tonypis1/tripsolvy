import { describe, expect, it, vi } from "vitest";

vi.mock("@/env/server", () => ({ serverEnv: { DATABASE_URL: undefined } }));

describe("getDb", () => {
  it("imports without connecting and throws a clear error when DATABASE_URL is missing", async () => {
    const { getDb } = await import("@/server/db/client");
    expect(() => getDb()).toThrow(/DATABASE_URL is not set/);
  });
});
