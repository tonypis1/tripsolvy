import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppAccess } from "@/server/invites/gate";

// The route's collaborators are replaced so the test sees only the gate decisions:
// who may call it, and that a refused caller never reaches the quota or the model.
vi.mock("@/server/app-enabled", () => ({ assertAppEnabled: () => {} }));

let access: AppAccess = { kind: "signed-out" };
vi.mock("@/server/invites/gate", () => ({
  getAppAccess: async () => access,
}));

const allowAiRequest = vi.fn(async () => true);
const getCheckDeps = vi.fn(async () => ({}));
vi.mock("@/server/check/runtime", () => ({
  allowAiRequest,
  getCheckDeps,
  photoOptInEnabled: () => false,
}));

type Outcome = { ok: true; result: { requestId: string } };
const runCheck = vi.fn<(...args: unknown[]) => Promise<Outcome>>(async () => ({
  ok: true,
  result: { requestId: "r1" },
}));
vi.mock("@/server/check/service", () => ({ runCheck }));

const recordRefusal = vi.fn(async () => {});
vi.mock("@/server/quota/reserve", () => ({ recordRefusal }));
vi.mock("@/server/quota/runtime", () => ({ getQuotaDeps: async () => ({}) }));
// Emails run after the response (`after()`), outside a request here: recorded only.
const afterEmail = vi.fn();
vi.mock("@/server/email/runtime", () => ({ afterEmail }));

const USER = {
  kind: "user" as const,
  userId: "00000000-0000-4000-8000-000000000001",
  locale: "en" as const,
  inviteRedeemed: true,
};

function form(): FormData {
  const body = new FormData();
  body.set(
    "image",
    new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }),
    "photo.jpg",
  );
  body.set("city", "rome");
  return body;
}

async function post() {
  const { POST } = await import("@/app/api/check/route");
  return POST(
    new Request("http://localhost/api/check", { method: "POST", body: form() }),
  );
}

describe("POST /api/check gate", () => {
  beforeEach(() => {
    allowAiRequest.mockClear();
    allowAiRequest.mockResolvedValue(true);
    getCheckDeps.mockClear();
    runCheck.mockClear();
    recordRefusal.mockClear();
    recordRefusal.mockResolvedValue(undefined);
  });

  it("answers 401 to a signed-out caller and reserves nothing", async () => {
    access = { kind: "signed-out" };
    const response = await post();
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthenticated" });
    expect(runCheck).not.toHaveBeenCalled();
    expect(allowAiRequest).not.toHaveBeenCalled();
    expect(recordRefusal).not.toHaveBeenCalled();
  });

  it("answers 403 closed to a user without a live invite (never redeemed or revoked)", async () => {
    access = { kind: "closed" };
    const response = await post();
    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: "closed" });
    expect(runCheck).not.toHaveBeenCalled();
    expect(allowAiRequest).not.toHaveBeenCalled();
    expect(recordRefusal).not.toHaveBeenCalled();
    expect(getCheckDeps).not.toHaveBeenCalled();
  });

  it("runs the Check for an admitted actor", async () => {
    access = { kind: "open", actor: USER };
    const response = await post();
    expect(response.status).toBe(200);
    expect(runCheck).toHaveBeenCalledTimes(1);
    expect(runCheck.mock.calls[0]?.[0]).toMatchObject({ actor: USER });
  });

  it("still answers 429 when the refusal row cannot be written", async () => {
    access = { kind: "open", actor: USER };
    allowAiRequest.mockResolvedValue(false);
    recordRefusal.mockRejectedValue(new Error("db down"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await post();
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "rate_limited" });
    expect(logged).toHaveBeenCalled();
    expect(runCheck).not.toHaveBeenCalled();
    logged.mockRestore();
  });
});
