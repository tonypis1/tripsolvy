import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Deps, Mailer } from "@/server/waitlist/types";

const requestHeaders = new Headers();
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));

const claimSend = vi.fn(async () => true);
const sendConfirmation = vi.fn<Mailer["sendConfirmation"]>(async () => {});
const rateLimit = vi.fn<(key: string) => Promise<boolean>>(async () => true);
const getWaitlistDeps = vi.fn(
  async () =>
    ({
      repo: { claimSend },
      mailer: { sendConfirmation },
      now: () => new Date("2026-12-04T10:00:00.000Z"),
      rateLimit,
      emailKey: (email: string) => `k(${email.length})`,
      baseUrl: "https://example.test",
    }) as unknown as Deps,
);
const hashClientIp = vi.fn((ip: string) => `h(${ip.length})`);
vi.mock("@/server/waitlist/runtime", () => ({
  getWaitlistDeps,
  hashClientIp,
}));

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

const valid = {
  locale: "it",
  email: "Anna@Example.com",
  nextCity: "rome",
  travelParty: "couple",
  consent: "yes",
};

const IDLE = { status: "idle" } as const;

describe("joinWaitlist server action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of [...requestHeaders.keys()]) requestHeaders.delete(key);
  });

  it("returns field errors for a bad email and missing consent, keeping the typed values", async () => {
    const { joinWaitlist } = await import("@/app/[locale]/waitlist/actions");
    const state = await joinWaitlist(
      IDLE,
      form({ locale: "it", email: "anna-at-example", nextCity: "paris" }),
    );
    expect(state).toEqual({
      status: "error",
      errors: { email: "invalid", consent: "required" },
      values: {
        email: "anna-at-example",
        nextCity: "paris",
        travelParty: "",
        consent: false,
      },
    });
    expect(claimSend).not.toHaveBeenCalled();
    expect(rateLimit).not.toHaveBeenCalled();
  });

  it("subscribes with the page locale and a hashed client IP", async () => {
    requestHeaders.set("x-forwarded-for", "203.0.113.7, 10.0.0.1");
    const { joinWaitlist } = await import("@/app/[locale]/waitlist/actions");
    const state = await joinWaitlist(IDLE, form(valid));
    expect(state).toEqual({ status: "success" });
    expect(hashClientIp).toHaveBeenCalledWith("203.0.113.7");
    const claim = (claimSend.mock.calls[0] as unknown[])[0] as Record<
      string,
      unknown
    >;
    expect(claim).toMatchObject({
      email: "anna@example.com",
      locale: "it",
      nextCity: "rome",
      travelParty: "couple",
      ipHash: "h(11)",
    });
    expect(sendConfirmation).toHaveBeenCalledTimes(1);
    expect(sendConfirmation.mock.calls[0]![0].locale).toBe("it");
  });

  it("answers success to a filled honeypot without storing anything", async () => {
    const { joinWaitlist } = await import("@/app/[locale]/waitlist/actions");
    const state = await joinWaitlist(
      IDLE,
      form({ ...valid, website: "http://spam.example" }),
    );
    expect(state).toEqual({ status: "success" });
    expect(claimSend).not.toHaveBeenCalled();
  });

  it("reports rate limiting as a form error", async () => {
    rateLimit.mockResolvedValueOnce(false);
    const { joinWaitlist } = await import("@/app/[locale]/waitlist/actions");
    const state = await joinWaitlist(IDLE, form(valid));
    expect(state).toMatchObject({
      status: "error",
      formError: "rate_limited",
    });
  });

  it("shows a generic error and logs only the error name and SQLSTATE", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    claimSend.mockRejectedValueOnce(
      new Error("waitlist_db_error", { cause: { code: "57P01" } }),
    );
    const { joinWaitlist } = await import("@/app/[locale]/waitlist/actions");
    const state = await joinWaitlist(IDLE, form(valid));
    expect(state).toMatchObject({ status: "error", formError: "server" });
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain("57P01");
    expect(logged).not.toContain("anna@example.com");
    expect(logged).not.toContain("203.0.113.7");
    log.mockRestore();
  });
});

describe("leaveWaitlist server action", () => {
  it("unsubscribes by token and reports invalid tokens", async () => {
    const unsubscribeByTokenHash = vi.fn(async () => true);
    getWaitlistDeps.mockResolvedValueOnce({
      repo: { unsubscribeByTokenHash },
    } as unknown as Deps);
    const { leaveWaitlist } = await import("@/app/[locale]/waitlist/actions");
    const token = "a".repeat(43);
    expect(await leaveWaitlist({ status: "idle" }, form({ token }))).toEqual({
      status: "unsubscribed",
    });
    expect(
      await leaveWaitlist({ status: "idle" }, form({ token: "short" })),
    ).toEqual({ status: "invalid" });
  });
});
