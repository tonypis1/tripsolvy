import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppAccess } from "@/server/invites/gate";

vi.mock("@/server/app-enabled", () => ({ assertAppEnabled: () => {} }));

let access: AppAccess = { kind: "signed-out" };
vi.mock("@/server/invites/gate", () => ({
  getAppAccess: async () => access,
}));
vi.mock("@/server/db/client", () => ({ getDb: async () => ({}) }));

const setFeedback = vi.fn(async () => true);
vi.mock("@/server/requests/feedback", () => ({ setFeedback }));

const ID = "00000000-0000-4000-8000-0000000000aa";

async function post() {
  const { POST } = await import("@/app/api/requests/[id]/feedback/route");
  return POST(
    new Request(`http://localhost/api/requests/${ID}/feedback`, {
      method: "POST",
      body: JSON.stringify({ feedback: "up" }),
    }),
    { params: Promise.resolve({ id: ID }) },
  );
}

describe("POST /api/requests/:id/feedback gate", () => {
  beforeEach(() => setFeedback.mockClear());

  it("answers 401 to a signed-out caller", async () => {
    access = { kind: "signed-out" };
    expect((await post()).status).toBe(401);
    expect(setFeedback).not.toHaveBeenCalled();
  });

  it("answers 403 closed to a user without a live invite", async () => {
    access = { kind: "closed" };
    const response = await post();
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "closed" });
    expect(setFeedback).not.toHaveBeenCalled();
  });

  it("saves the feedback for an admitted actor", async () => {
    const actor = { kind: "anon" as const, anonId: ID };
    access = { kind: "open", actor };
    expect((await post()).status).toBe(200);
    expect(setFeedback).toHaveBeenCalledWith(actor, ID, "up", {});
  });
});
