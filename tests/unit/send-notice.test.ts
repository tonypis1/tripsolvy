import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  BETA_NOTICE,
  parseSendNoticeArgs,
  runSendNotice,
  type NoticeMailer,
  type SendNoticeDeps,
} from "@/server/admin/send-notice";
import { invites, waitlist, waitlistNotices } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { createInviteRepository } from "@/server/invites/repository";
import { createNoticeRepository } from "@/server/waitlist/notices";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const BASE_URL = "https://beta.example";

type Sent = { to: string; locale: "en" | "it"; siteUrl: string };

describe("parseSendNoticeArgs", () => {
  it("reads the dry run and the confirmation", () => {
    expect(parseSendNoticeArgs(["--dry-run"])).toEqual({
      ok: true,
      options: { dryRun: true, confirm: undefined },
    });
    expect(parseSendNoticeArgs(["--confirm", "12"])).toEqual({
      ok: true,
      options: { dryRun: false, confirm: "12" },
    });
  });

  it("refuses unknown options, stray words and an email list", () => {
    expect(parseSendNoticeArgs(["--force"]).ok).toBe(false);
    expect(parseSendNoticeArgs(["now"]).ok).toBe(false);
    // It always goes to every confirmed address: no list to pick from.
    expect(parseSendNoticeArgs(["--emails", "a@x.com"]).ok).toBe(false);
  });
});

describe("runSendNotice (PGlite)", () => {
  let db: Db;
  let sent: Sent[];
  let out: string[];
  let mailerBuilt: number;
  let failFor: Set<string>;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.delete(waitlistNotices);
    await db.delete(invites);
    await db.delete(waitlist);
    sent = [];
    out = [];
    mailerBuilt = 0;
    failFor = new Set();
  });

  function deps(overrides: Partial<SendNoticeDeps> = {}): SendNoticeDeps {
    const mailer: NoticeMailer = {
      async sendBetaNotice(args) {
        if (failFor.has(args.to)) {
          throw new Error("Resend rejected the beta notice email (x, 500)");
        }
        sent.push(args);
      },
    };
    return {
      repo: createNoticeRepository(db),
      baseUrl: BASE_URL,
      transport: "resend",
      getMailer: async () => {
        mailerBuilt += 1;
        return mailer;
      },
      out: (line) => out.push(line),
      pause: async () => {},
      ...overrides,
    };
  }

  async function addWaitlist(
    email: string,
    locale: "en" | "it",
    confirmed = true,
  ) {
    const [row] = await db
      .insert(waitlist)
      .values({
        email,
        locale,
        tokenHash: `t-${email}`,
        tokenExpiresAt: new Date(Date.now() + 86_400_000),
        consentTextVersion: "1",
        confirmedAt: confirmed ? new Date() : null,
      })
      .returning();
    return row!;
  }

  const run = (
    flags: { dryRun?: boolean; confirm?: string } = {},
    extra: Partial<SendNoticeDeps> = {},
  ) =>
    runSendNotice(
      { dryRun: flags.dryRun ?? false, confirm: flags.confirm },
      deps(extra),
    );

  it("without --confirm: exit 1, nothing sent, nothing recorded", async () => {
    await addWaitlist("a@example.com", "it");

    expect(await run()).toBe(1);

    expect(sent).toEqual([]);
    expect(mailerBuilt).toBe(0);
    expect(await db.select().from(waitlistNotices)).toHaveLength(0);
    expect(out.join("\n")).toContain("--confirm 1");
  });

  it("refuses a count that does not match", async () => {
    await addWaitlist("a@example.com", "it");
    await addWaitlist("b@example.com", "en");

    expect(await run({ confirm: "3" })).toBe(1);

    expect(sent).toEqual([]);
    expect(await db.select().from(waitlistNotices)).toHaveLength(0);
  });

  it("dry run: lists every confirmed address with its language, writes nothing", async () => {
    await addWaitlist("a@example.com", "it");
    await addWaitlist("b@example.com", "en");
    await addWaitlist("c@example.com", "en", false);

    expect(await run({ dryRun: true })).toBe(0);

    expect(mailerBuilt).toBe(0);
    expect(sent).toEqual([]);
    expect(await db.select().from(waitlistNotices)).toHaveLength(0);
    const text = out.join("\n");
    expect(text).toContain("To notify (2)");
    expect(text).toContain("a@example.com\tit");
    expect(text).toContain("b@example.com\ten");
    expect(text).not.toContain("c@example.com");
  });

  it("sends to every confirmed address, invited or not, in its language", async () => {
    const a = await addWaitlist("a@example.com", "it");
    await addWaitlist("b@example.com", "en");
    await addWaitlist("c@example.com", "en", false);
    await createInviteRepository(db).insertInvite("f".repeat(64), a.id);

    expect(await run({ confirm: "2" })).toBe(0);

    expect(sent).toEqual([
      { to: "a@example.com", locale: "it", siteUrl: BASE_URL },
      { to: "b@example.com", locale: "en", siteUrl: BASE_URL },
    ]);
    const rows = await db.select().from(waitlistNotices);
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.notice === BETA_NOTICE)).toBe(true);
  });

  it("a second run emails nobody twice and only counts the new addresses", async () => {
    await addWaitlist("a@example.com", "it");
    expect(await run({ confirm: "1" })).toBe(0);
    await addWaitlist("b@example.com", "en");
    sent = [];
    out = [];

    expect(await run({ confirm: "2" })).toBe(1);
    expect(sent).toEqual([]);
    expect(await run({ confirm: "1" })).toBe(0);
    expect(sent.map(({ to }) => to)).toEqual(["b@example.com"]);
    expect(out.join("\n")).toContain("Already notified: 1");

    sent = [];
    expect(await run()).toBe(0);
    expect(sent).toEqual([]);
    expect(out.join("\n")).toContain("Nobody to notify");
  });

  it("stops at the first failed email, keeps it unrecorded, and a rerun finishes", async () => {
    await addWaitlist("a@example.com", "it");
    await addWaitlist("b@example.com", "en");
    await addWaitlist("c@example.com", "en");
    failFor.add("b@example.com");

    expect(await run({ confirm: "3" })).toBe(1);

    expect(sent.map(({ to }) => to)).toEqual(["a@example.com"]);
    expect(await db.select().from(waitlistNotices)).toHaveLength(1);
    const report = out.join("\n");
    expect(report).toMatch(/failed[\s\S]*b@example\.com/i);
    expect(report).toMatch(/not attempted[\s\S]*c@example\.com/i);

    failFor.clear();
    sent = [];
    expect(await run({ confirm: "2" })).toBe(0);
    expect(sent.map(({ to }) => to)).toEqual([
      "b@example.com",
      "c@example.com",
    ]);
  });

  it("forgets the record when the waitlist row is deleted (unsubscribe)", async () => {
    await addWaitlist("a@example.com", "it");
    expect(await run({ confirm: "1" })).toBe(0);

    await db.delete(waitlist);

    expect(await db.select().from(waitlistNotices)).toHaveLength(0);
  });

  it("pauses between emails and refuses non-https links on Resend", async () => {
    await addWaitlist("a@example.com", "it");
    await addWaitlist("b@example.com", "en");
    const pauses: number[] = [];

    expect(
      await run({ confirm: "2" }, { baseUrl: "http://localhost:3000" }),
    ).toBe(1);
    expect(sent).toEqual([]);

    expect(
      await run(
        { confirm: "2" },
        {
          pause: async (ms) => {
            pauses.push(ms);
          },
        },
      ),
    ).toBe(0);
    expect(pauses).toHaveLength(1);
    expect(pauses[0]).toBeGreaterThanOrEqual(500);
  });
});
