import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { brand } from "@/config/brand";
import { EnvError, parseServerEnv, type ServerEnv } from "@/env/server";
import {
  createMailer,
  maskEmail,
  type ResendLike,
  type SentEmail,
} from "@/server/email/mailer";

const confirmUrl = "https://example.com/it/waitlist/confirm?token=abc123";
const unsubscribeUrl =
  "https://example.com/it/waitlist/unsubscribe?token=def456";

function env(overrides: Partial<ServerEnv> = {}): ServerEnv {
  return {
    NODE_ENV: "test",
    EMAIL_TRANSPORT: "resend",
    RESEND_API_KEY: "re_test",
    ...overrides,
  } as ServerEnv;
}

function fakeResend(error: unknown = null) {
  const send = vi.fn<ResendLike["emails"]["send"]>(async () =>
    error
      ? { data: null, error: error as { name?: string } }
      : { data: { id: "id_1" }, error: null },
  );
  const resend: ResendLike = { emails: { send } };
  return { resend, send };
}

type Payload = {
  from: string;
  replyTo: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
};

describe("createMailer with the resend transport", () => {
  it("sends an Italian email with both URLs, a plain-text part and the brand sender", async () => {
    const { resend, send } = fakeResend();
    const mailer = createMailer(env({ VERCEL_ENV: "production" }), { resend });
    await mailer.sendConfirmation({
      to: "ada@example.com",
      locale: "it",
      confirmUrl,
      unsubscribeUrl,
    });

    expect(send).toHaveBeenCalledTimes(1);
    const payload = send.mock.calls[0]![0] as unknown as Payload;
    expect(payload.from).toBe(`${brand.name} <infots@tripsolvy.com>`);
    expect(payload.from).toContain("infots@tripsolvy.com");
    expect(payload.replyTo).toBe(`${brand.name} <infots@tripsolvy.com>`);
    expect(payload.to).toEqual(["ada@example.com"]);
    expect(payload.subject).toContain("Conferma");
    expect(payload.html).toContain('lang="it"');
    expect(payload.html).toContain("Conferma");
    expect(payload.html).toContain(confirmUrl);
    expect(payload.html).toContain(unsubscribeUrl);
    expect(payload.text.length).toBeGreaterThan(20);
    expect(payload.text).toContain(confirmUrl);
    expect(payload.text).toContain(unsubscribeUrl);
    expect(payload.text).not.toContain("<");
    expect(payload.headers["List-Unsubscribe"]).toBe(`<${unsubscribeUrl}>`);
  });

  it("sends an English email with both URLs", async () => {
    const { resend, send } = fakeResend();
    const mailer = createMailer(env(), { resend });
    await mailer.sendConfirmation({
      to: "ada@example.com",
      locale: "en",
      confirmUrl,
      unsubscribeUrl,
    });
    const payload = send.mock.calls[0]![0] as unknown as Payload;
    expect(payload.subject).toContain("Confirm");
    expect(payload.subject).not.toContain("Conferma");
    expect(payload.html).toContain('lang="en"');
    expect(payload.html).toContain("48 hours");
    expect(payload.html).toContain(confirmUrl);
    expect(payload.html).toContain(unsubscribeUrl);
    expect(payload.text).toContain(confirmUrl);
    expect(payload.text).toContain(unsubscribeUrl);
  });

  it("drops recipients outside the allowlist on previews without calling Resend", async () => {
    const { resend, send } = fakeResend();
    const warn = vi.fn();
    const mailer = createMailer(
      env({
        VERCEL_ENV: "preview",
        WAITLIST_EMAIL_ALLOWLIST: "founder@example.com",
      }),
      { resend, warn },
    );
    await mailer.sendConfirmation({
      to: "stranger@example.org",
      locale: "en",
      confirmUrl,
      unsubscribeUrl,
    });
    expect(send).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).toContain("s***@example.org");
    expect(logged).not.toContain("stranger@example.org");
    expect(logged).not.toContain("http");
    expect(logged).not.toContain("abc123");
  });

  it("drops everything on previews when the allowlist is missing", async () => {
    const { resend, send } = fakeResend();
    const mailer = createMailer(env({ VERCEL_ENV: "preview" }), {
      resend,
      warn: () => {},
    });
    await mailer.sendConfirmation({
      to: "a@example.com",
      locale: "en",
      confirmUrl,
      unsubscribeUrl,
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("sends to allow-listed recipients on previews, ignoring case and spaces", async () => {
    const { resend, send } = fakeResend();
    const mailer = createMailer(
      env({
        VERCEL_ENV: "preview",
        WAITLIST_EMAIL_ALLOWLIST: "x@example.com, Founder@Example.com ",
      }),
      { resend },
    );
    await mailer.sendConfirmation({
      to: "founder@example.com",
      locale: "en",
      confirmUrl,
      unsubscribeUrl,
    });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("throws an error without address or URL when Resend returns an error", async () => {
    const { resend } = fakeResend({
      name: "validation_error",
      message: "Invalid to address ada@example.com",
      statusCode: 422,
    });
    const mailer = createMailer(env({ VERCEL_ENV: "production" }), { resend });
    const error = await mailer
      .sendConfirmation({
        to: "ada@example.com",
        locale: "en",
        confirmUrl,
        unsubscribeUrl,
      })
      .then(
        () => undefined,
        (e: unknown) => e as Error,
      );
    expect(error).toBeInstanceOf(Error);
    expect(error!.message).toContain("validation_error");
    expect(error!.message).not.toContain("ada@example.com");
    expect(error!.message).not.toContain("http");
  });

  it("fails clearly when the transport is resend but no client or key exists", () => {
    expect(() => createMailer(env({ RESEND_API_KEY: undefined }))).toThrow(
      /RESEND_API_KEY/,
    );
  });
});

describe("createMailer with the log transport", () => {
  it("writes the full message including both URLs to the log sink", async () => {
    const sink = vi.fn<(msg: SentEmail) => void>();
    const mailer = createMailer(
      env({ EMAIL_TRANSPORT: "log", RESEND_API_KEY: undefined }),
      { logSink: sink },
    );
    await mailer.sendConfirmation({
      to: "ada@example.com",
      locale: "it",
      confirmUrl,
      unsubscribeUrl,
    });
    expect(sink).toHaveBeenCalledTimes(1);
    const msg = sink.mock.calls[0]![0];
    expect(msg.to).toBe("ada@example.com");
    expect(msg.confirmUrl).toBe(confirmUrl);
    expect(msg.unsubscribeUrl).toBe(unsubscribeUrl);
    expect(msg.subject).toContain("Conferma");
    expect(msg.html).toContain(confirmUrl);
    expect(msg.text).toContain(confirmUrl);
  });

  it("refuses to log in production", async () => {
    const sink = vi.fn();
    const mailer = createMailer(
      env({
        EMAIL_TRANSPORT: "log",
        RESEND_API_KEY: undefined,
        VERCEL_ENV: "production",
      }),
      { logSink: sink },
    );
    await expect(
      mailer.sendConfirmation({
        to: "ada@example.com",
        locale: "en",
        confirmUrl,
        unsubscribeUrl,
      }),
    ).rejects.toThrow(/production/);
    expect(sink).not.toHaveBeenCalled();
  });
});

describe("mailer hardening", () => {
  it("writes '48 ore' in the Italian body", async () => {
    const sink = vi.fn<(msg: SentEmail) => void>();
    const mailer = createMailer(
      env({ EMAIL_TRANSPORT: "log", RESEND_API_KEY: undefined }),
      { logSink: sink },
    );
    await mailer.sendConfirmation({
      to: "ada@example.com",
      locale: "it",
      confirmUrl,
      unsubscribeUrl,
    });
    const msg = sink.mock.calls[0]![0];
    expect(msg.html).toContain("48 ore");
    expect(msg.text).toContain("48 ore");
  });

  it("does not claim that nothing is stored in the 'why' line", async () => {
    const sink = vi.fn<(msg: SentEmail) => void>();
    const mailer = createMailer(
      env({ EMAIL_TRANSPORT: "log", RESEND_API_KEY: undefined }),
      { logSink: sink },
    );
    for (const locale of ["en", "it"] as const) {
      await mailer.sendConfirmation({
        to: "ada@example.com",
        locale,
        confirmUrl,
        unsubscribeUrl,
      });
    }
    expect(sink.mock.calls[0]![0].text).toMatch(/after 7 days/);
    expect(sink.mock.calls[1]![0].text).toMatch(/dopo 7 giorni/);
  });

  it("trims and lowercases the recipient", async () => {
    const { resend, send } = fakeResend();
    const mailer = createMailer(env(), { resend });
    await mailer.sendConfirmation({
      to: "  Ada@Example.COM ",
      locale: "en",
      confirmUrl,
      unsubscribeUrl,
    });
    const payload = send.mock.calls[0]![0] as unknown as Payload;
    expect(payload.to).toEqual(["ada@example.com"]);
  });

  it("applies the preview allowlist to the log transport too", async () => {
    const sink = vi.fn();
    const warn = vi.fn();
    const mailer = createMailer(
      env({
        EMAIL_TRANSPORT: "log",
        RESEND_API_KEY: undefined,
        VERCEL_ENV: "preview",
        WAITLIST_EMAIL_ALLOWLIST: "founder@example.com",
      }),
      { logSink: sink, warn },
    );
    await mailer.sendConfirmation({
      to: "stranger@example.org",
      locale: "en",
      confirmUrl,
      unsubscribeUrl,
    });
    expect(sink).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("rejects the log transport in production before rendering anything", async () => {
    const sink = vi.fn();
    const mailer = createMailer(
      env({
        EMAIL_TRANSPORT: "log",
        RESEND_API_KEY: undefined,
        VERCEL_ENV: "production",
      }),
      { logSink: sink },
    );
    // An unknown locale makes translation/rendering fail with a different error:
    // the production check must come first.
    await expect(
      mailer.sendConfirmation({
        to: "ada@example.com",
        locale: "xx" as "en",
        confirmUrl,
        unsubscribeUrl,
      }),
    ).rejects.toThrow(/not allowed in production/);
  });

  it("on Vercel the log transport writes no file: one masked line, no URLs", async () => {
    const warn = vi.fn();
    const mailer = createMailer(
      env({
        EMAIL_TRANSPORT: "log",
        RESEND_API_KEY: undefined,
        VERCEL: "1",
        VERCEL_ENV: "preview",
        WAITLIST_EMAIL_ALLOWLIST: "founder@example.com",
      }),
      { warn },
    );
    await expect(
      mailer.sendConfirmation({
        to: "founder@example.com",
        locale: "en",
        confirmUrl,
        unsubscribeUrl,
      }),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    const line = String(warn.mock.calls[0]![0]);
    expect(line).toContain("f***@example.com");
    expect(line).not.toContain("founder@example.com");
    expect(line).not.toContain("http");
    expect(line).not.toContain("abc123");
    // The transport is "log" by configuration; the line must not guess why.
    expect(line).toContain("EMAIL_TRANSPORT=log");
    expect(line).not.toContain("RESEND_API_KEY");
  });
});

describe("maskEmail", () => {
  it("keeps the first character and the domain", () => {
    expect(maskEmail("ada@example.com")).toBe("a***@example.com");
    expect(maskEmail("not-an-email")).toBe("***");
  });
});

describe("mailer module hygiene", () => {
  it("starts with the server-only marker", () => {
    const source = readFileSync(
      fileURLToPath(
        new URL("../../src/server/email/mailer.ts", import.meta.url),
      ),
      "utf8",
    );
    expect(source.startsWith('import "server-only";')).toBe(true);
  });
});

describe("EMAIL_TRANSPORT validation", () => {
  it("rejects EMAIL_TRANSPORT=resend without RESEND_API_KEY", () => {
    let error: unknown;
    try {
      parseServerEnv({ NODE_ENV: "test", EMAIL_TRANSPORT: "resend" });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).variables).toContain("RESEND_API_KEY");
  });

  it("accepts EMAIL_TRANSPORT=resend with a key", () => {
    const result = parseServerEnv({
      NODE_ENV: "test",
      EMAIL_TRANSPORT: "resend",
      RESEND_API_KEY: "re_x",
    });
    expect(result.EMAIL_TRANSPORT).toBe("resend");
  });
});

describe("sendBudgetAlert", () => {
  it("sends an Italian alert with level, spend and next step, and no links", async () => {
    const { resend, send } = fakeResend();
    const mailer = createMailer(env({ VERCEL_ENV: "production" }), { resend });
    await mailer.sendBudgetAlert({
      to: "Founder@Example.com",
      level: "free_paused",
      spentEur: 150,
      ceilingEur: 150,
    });
    const payload = send.mock.calls[0]![0] as unknown as Payload;
    expect(payload.to).toEqual(["founder@example.com"]);
    expect(payload.subject).toContain("100%");
    expect(payload.html).toContain('lang="it"');
    expect(payload.text).toContain("150,00");
    expect(payload.text).toContain("gratuite e anonime");
    expect(payload.text).not.toContain("http");
  });

  it("throws without the address when Resend rejects", async () => {
    const { resend } = fakeResend({ name: "validation_error" });
    const mailer = createMailer(env({ VERCEL_ENV: "production" }), { resend });
    const error = await mailer
      .sendBudgetAlert({
        to: "founder@example.com",
        level: "warn50",
        spentEur: 75,
        ceilingEur: 150,
      })
      .catch((e: unknown) => e as Error);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain("founder@");
  });

  it("applies the preview allowlist", async () => {
    const { resend, send } = fakeResend();
    const warn = vi.fn();
    const mailer = createMailer(env({ VERCEL_ENV: "preview" }), {
      resend,
      warn,
    });
    await mailer.sendBudgetAlert({
      to: "founder@example.com",
      level: "warn80",
      spentEur: 120,
      ceilingEur: 150,
    });
    expect(send).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
