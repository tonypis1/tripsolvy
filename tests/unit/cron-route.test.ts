import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Deps } from "@/server/waitlist/types";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/env/server", () => ({ serverEnv: { CRON_SECRET: "s3cret-value" } }));

const deleteUnconfirmedCreatedBefore = vi.fn<(cutoff: Date) => Promise<number>>(
  async () => 3,
);
const getPurgeDeps = vi.fn(
  async () =>
    ({
      repo: { deleteUnconfirmedCreatedBefore },
      now: () => new Date("2026-12-11T03:00:00.000Z"),
    }) as unknown as Deps,
);
vi.mock("@/server/waitlist/runtime", () => ({ getPurgeDeps }));

const purgeAnonymousUse = vi.fn(async () => 2);
vi.mock("@/server/anon/purge", () => ({ purgeAnonymousUse }));
vi.mock("@/server/anon/runtime", () => ({
  getAnonPurgeDeps: async () => ({}),
}));

const call = async (authorization?: string) => {
  const { GET } = await import("@/app/api/cron/waitlist-purge/route");
  const headers = new Headers();
  if (authorization !== undefined) headers.set("authorization", authorization);
  return GET(
    new Request("http://localhost/api/cron/waitlist-purge", { headers }),
  );
};

describe("GET /api/cron/waitlist-purge", () => {
  beforeEach(() => {
    deleteUnconfirmedCreatedBefore.mockClear();
    getPurgeDeps.mockClear();
    purgeAnonymousUse.mockClear();
  });

  it("returns 401 without a bearer token and purges nothing", async () => {
    const response = await call();
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(deleteUnconfirmedCreatedBefore).not.toHaveBeenCalled();
    expect(purgeAnonymousUse).not.toHaveBeenCalled();
  });

  it("returns 401 with a wrong bearer token", async () => {
    expect((await call("Bearer wrong")).status).toBe(401);
    expect((await call("s3cret-value")).status).toBe(401);
    expect((await call("Bearer s3cret-valuex")).status).toBe(401);
    expect(deleteUnconfirmedCreatedBefore).not.toHaveBeenCalled();
  });

  it("purges pending rows older than 7 days and anonymous use, and returns the counts", async () => {
    const response = await call("Bearer s3cret-value");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      deleted: 3,
      anonymousSessions: 2,
    });
    expect(deleteUnconfirmedCreatedBefore).toHaveBeenCalledWith(
      new Date("2026-12-04T03:00:00.000Z"),
    );
  });

  it("answers 500 with a scrubbed log when the purge fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    deleteUnconfirmedCreatedBefore.mockRejectedValueOnce(
      new Error("waitlist_db_error", { cause: { code: "08006" } }),
    );
    const response = await call("Bearer s3cret-value");
    expect(response.status).toBe(500);
    const logged = JSON.stringify(error.mock.calls);
    expect(logged).toContain("08006");
    // One failing purge never holds back the other.
    expect(purgeAnonymousUse).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it("answers 500 when only the anonymous purge fails, after the waitlist purge ran", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    purgeAnonymousUse.mockRejectedValueOnce(new Error("db down"));
    const response = await call("Bearer s3cret-value");
    expect(response.status).toBe(500);
    expect(deleteUnconfirmedCreatedBefore).toHaveBeenCalledOnce();
    error.mockRestore();
  });
});
