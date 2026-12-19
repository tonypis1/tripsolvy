import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  parseSendInvitesArgs,
  runSendInvites,
  type InviteMailer,
  type SendInvitesDeps,
} from "@/server/admin/send-invites";
import { anonSessions, invites, waitlist } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { createInviteRepository } from "@/server/invites/repository";
import { isRedeemable } from "@/server/invites/service";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const BASE_URL = "https://beta.example";

type Sent = { to: string; locale: "en" | "it"; inviteUrl: string };

describe("scripts/admin/server-only-shim.mjs", () => {
  // admin:send-invites runs without the react-server condition (react-email cannot
  // render under it), so `server-only` must load through this shim instead.
  const run = (args: string[]) =>
    spawnSync(
      process.execPath,
      [...args, "--input-type=module", "-e", 'await import("server-only");'],
      { cwd: process.cwd(), encoding: "utf8" },
    );

  it("lets a plain Node process import server-only", () => {
    expect(run([]).status).not.toBe(0);
    const shimmed = run(["--import", "./scripts/admin/server-only-shim.mjs"]);
    expect(shimmed.stderr).toBe("");
    expect(shimmed.status).toBe(0);
  });
});

describe("parseSendInvitesArgs", () => {
  it("reads the emails, the dry run and the confirmation", () => {
    expect(
      parseSendInvitesArgs(["--emails", "a@x.com, b@y.com", "--confirm", "2"]),
    ).toEqual({
      ok: true,
      options: { emails: ["a@x.com", "b@y.com"], dryRun: false, confirm: "2" },
    });
    expect(parseSendInvitesArgs(["--emails", "a@x.com", "--dry-run"])).toEqual({
      ok: true,
      options: { emails: ["a@x.com"], dryRun: true, confirm: undefined },
    });
  });

  it("refuses a missing list, unknown options and stray words", () => {
    expect(parseSendInvitesArgs([]).ok).toBe(false);
    expect(parseSendInvitesArgs(["--emails", " , "]).ok).toBe(false);
    expect(parseSendInvitesArgs(["--emails", "a@x.com", "--force"]).ok).toBe(
      false,
    );
    expect(parseSendInvitesArgs(["--emails", "a@x.com", "now"]).ok).toBe(false);
  });
});

describe("runSendInvites (PGlite)", () => {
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
    await db.delete(anonSessions);
    await db.delete(invites);
    await db.delete(waitlist);
    sent = [];
    out = [];
    mailerBuilt = 0;
    failFor = new Set();
  });

  function deps(overrides: Partial<SendInvitesDeps> = {}): SendInvitesDeps {
    const mailer: InviteMailer = {
      async sendInvite(args) {
        if (failFor.has(args.to)) {
          throw new Error("Resend rejected the invite email (x, status 500)");
        }
        sent.push(args);
      },
    };
    return {
      repo: createInviteRepository(db),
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
    emails: string[],
    flags: { dryRun?: boolean; confirm?: string } = {},
    extra: Partial<SendInvitesDeps> = {},
  ) =>
    runSendInvites(
      { emails, dryRun: flags.dryRun ?? false, confirm: flags.confirm },
      deps(extra),
    );

  it("without --confirm: exit 1, no email, no invite created", async () => {
    await addWaitlist("a@example.com", "it");

    expect(await run(["a@example.com"])).toBe(1);

    expect(sent).toEqual([]);
    expect(mailerBuilt).toBe(0);
    expect(await db.select().from(invites)).toHaveLength(0);
    expect(out.join("\n")).toContain("--confirm 1");
  });

  it("refuses --confirm 3 when 2 people would be invited", async () => {
    await addWaitlist("a@example.com", "it");
    await addWaitlist("b@example.com", "en");

    expect(
      await run(["a@example.com", "b@example.com"], { confirm: "3" }),
    ).toBe(1);

    expect(sent).toEqual([]);
    expect(await db.select().from(invites)).toHaveLength(0);
  });

  it("dry run: lists the recipients, builds no mailer and writes nothing", async () => {
    await addWaitlist("a@example.com", "it");
    await addWaitlist("b@example.com", "en", false);

    expect(
      await run(["a@example.com", "b@example.com"], {
        dryRun: true,
        confirm: "1",
      }),
    ).toBe(0);

    expect(mailerBuilt).toBe(0);
    expect(sent).toEqual([]);
    expect(await db.select().from(invites)).toHaveLength(0);
    const text = out.join("\n");
    expect(text).toContain("a@example.com\tit");
    expect(text).toContain(`${BASE_URL}/it/invite/`);
    expect(text).toMatch(/not confirmed[\s\S]*b@example\.com/);
  });

  it("sends one invite per confirmed address, in its language, with a working link", async () => {
    await addWaitlist("a@example.com", "it");
    await addWaitlist("b@example.com", "en");
    await addWaitlist("c@example.com", "en", false);

    const code = await run(
      [" A@Example.com", "b@example.com", "c@example.com", "nobody@x.com"],
      { confirm: "2" },
    );

    expect(code).toBe(0);
    expect(sent.map(({ to, locale }) => [to, locale])).toEqual([
      ["a@example.com", "it"],
      ["b@example.com", "en"],
    ]);
    expect(sent[0]!.inviteUrl).toMatch(
      new RegExp(`^${BASE_URL}/it/invite/[A-HJ-NP-Z2-9]{26}$`),
    );
    const repo = createInviteRepository(db);
    for (const { inviteUrl } of sent) {
      expect(await isRedeemable(inviteUrl.split("/").at(-1)!, repo)).toBe(true);
    }
    expect(await db.select().from(invites)).toHaveLength(2);
  });

  it("a second run emails nobody twice", async () => {
    await addWaitlist("a@example.com", "it");
    await addWaitlist("b@example.com", "en");
    expect(await run(["a@example.com"], { confirm: "1" })).toBe(0);
    sent = [];
    out = [];

    // Same list plus one: only the new person counts and is emailed.
    expect(
      await run(["a@example.com", "b@example.com"], { confirm: "2" }),
    ).toBe(1);
    expect(sent).toEqual([]);
    expect(
      await run(["a@example.com", "b@example.com"], { confirm: "1" }),
    ).toBe(0);

    expect(sent.map(({ to }) => to)).toEqual(["b@example.com"]);
    expect(out.join("\n")).toMatch(/already invited[\s\S]*a@example\.com/);
    expect(await db.select().from(invites)).toHaveLength(2);
  });

  it("skips addresses that already hold an invite from admin:invites", async () => {
    const row = await addWaitlist("a@example.com", "it");
    await createInviteRepository(db).insertInvite("f".repeat(64), row.id);

    // Nobody left to invite: nothing to confirm, nothing sent.
    expect(await run(["a@example.com"])).toBe(0);

    expect(sent).toEqual([]);
    expect(out.join("\n")).toContain("Nobody to invite");
    expect(await db.select().from(invites)).toHaveLength(1);
  });

  it("stops at the first failed email, removes its unsent invite, and a rerun finishes the list", async () => {
    await addWaitlist("a@example.com", "it");
    await addWaitlist("b@example.com", "en");
    await addWaitlist("c@example.com", "en");
    failFor.add("b@example.com");

    expect(
      await run(["a@example.com", "b@example.com", "c@example.com"], {
        confirm: "3",
      }),
    ).toBe(1);

    expect(sent.map(({ to }) => to)).toEqual(["a@example.com"]);
    // Only a's invite is left: b's was never delivered, c was not attempted.
    expect(await db.select().from(invites)).toHaveLength(1);
    const report = out.join("\n");
    expect(report).toMatch(/failed[\s\S]*b@example\.com/i);
    expect(report).toMatch(/not attempted[\s\S]*c@example\.com/i);
    expect(report).not.toMatch(/sent b@example\.com/);

    failFor.clear();
    sent = [];
    expect(
      await run(["a@example.com", "b@example.com", "c@example.com"], {
        confirm: "2",
      }),
    ).toBe(0);
    expect(sent.map(({ to }) => to)).toEqual([
      "b@example.com",
      "c@example.com",
    ]);
    expect(await db.select().from(invites)).toHaveLength(3);
  });

  it("never removes an invite that someone already started", async () => {
    const row = await addWaitlist("a@example.com", "it");
    const repo = createInviteRepository(db);
    await repo.insertInvite("a".repeat(64), row.id);
    const [invite] = await db.select().from(invites);
    await repo.claimAnonSession(invite!.id);

    expect(await repo.deleteUnusedInvite("a".repeat(64))).toBe(false);
    expect(await db.select().from(invites)).toHaveLength(1);
  });

  it("pauses between emails to stay under the Resend rate limit", async () => {
    await addWaitlist("a@example.com", "it");
    await addWaitlist("b@example.com", "en");
    const pauses: number[] = [];

    await run(
      ["a@example.com", "b@example.com"],
      { confirm: "2" },
      {
        pause: async (ms) => {
          pauses.push(ms);
        },
      },
    );

    expect(pauses).toHaveLength(1);
    expect(pauses[0]).toBeGreaterThanOrEqual(500);
  });

  it("refuses a real send through Resend with links that are not https", async () => {
    await addWaitlist("a@example.com", "it");

    expect(
      await run(
        ["a@example.com"],
        { confirm: "1" },
        { baseUrl: "http://localhost:3000" },
      ),
    ).toBe(1);
    expect(sent).toEqual([]);
    expect(await db.select().from(invites)).toHaveLength(0);

    // The log transport (local rehearsal) may use localhost links.
    expect(
      await run(
        ["a@example.com"],
        { confirm: "1" },
        { baseUrl: "http://localhost:3000", transport: "log" },
      ),
    ).toBe(0);
    expect(sent).toHaveLength(1);
  });
});
