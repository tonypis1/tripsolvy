import { describe, expect, it, vi } from "vitest";
import { deferMailer } from "@/server/waitlist/deferred-mailer";
import type { Mailer } from "@/server/waitlist/types";

const args = {
  to: "anna@example.com",
  locale: "en" as const,
  confirmUrl: "https://example.test/en/waitlist/confirm?token=tok123",
  unsubscribeUrl: "https://example.test/en/waitlist/unsubscribe?token=tok123",
};

describe("deferMailer", () => {
  it("schedules the send instead of awaiting it, so timing reveals nothing", async () => {
    const tasks: (() => Promise<void>)[] = [];
    const inner: Mailer = { sendConfirmation: vi.fn(async () => {}) };
    const mailer = deferMailer(inner, (task) => tasks.push(task));

    await mailer.sendConfirmation(args);
    expect(inner.sendConfirmation).not.toHaveBeenCalled();
    expect(tasks).toHaveLength(1);

    await tasks[0]!();
    expect(inner.sendConfirmation).toHaveBeenCalledWith(args);
  });

  it("logs a scrubbed line when the scheduled send fails", async () => {
    const tasks: (() => Promise<void>)[] = [];
    const log = vi.fn();
    const failure = Object.assign(
      new Error(`Resend rejected ${args.to} ${args.confirmUrl}`),
      { name: "ResendError", code: "ECONNRESET" },
    );
    const mailer = deferMailer(
      {
        sendConfirmation: async () => {
          throw failure;
        },
      },
      (task) => tasks.push(task),
      log,
    );
    await mailer.sendConfirmation(args);
    await expect(tasks[0]!()).resolves.toBeUndefined();
    const line = JSON.stringify(log.mock.calls);
    expect(line).toContain("ResendError");
    expect(line).toContain("ECONNRESET");
    expect(line).not.toContain("anna@example.com");
    expect(line).not.toContain("tok123");
    expect(line).not.toContain("http");
  });
});
