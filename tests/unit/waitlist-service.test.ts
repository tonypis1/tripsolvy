import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { waitlist, waitlistSuppressions } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { createWaitlistRepository } from "@/server/waitlist/repository";
import {
  CONSENT_TEXT_VERSION,
  confirm,
  purgeUnconfirmed,
  subscribe,
  unsubscribe,
  WAITLIST_RULES,
} from "@/server/waitlist/service";
import { hashEmail, normalizeEmail } from "@/server/waitlist/normalize";
import { hashToken, newToken } from "@/server/waitlist/tokens";
import { hmacHex } from "@/server/ip-hash";
import type {
  ClaimSendInput,
  Deps,
  Mailer,
  SubscribeInput,
  WaitlistRepository,
} from "@/server/waitlist/types";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

type SentConfirmation = Parameters<Mailer["sendConfirmation"]>[0];

const START = new Date("2026-12-04T10:00:00.000Z");
const BASE_URL = "https://example.test";
const KEY_SECRET = "test-key-secret";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

const tokenFrom = (url: string) => {
  const token = new URL(url).searchParams.get("token");
  if (!token) throw new Error(`no token in ${url}`);
  return token;
};

describe("waitlist service", () => {
  let db: Db;
  let repo: WaitlistRepository;
  let sent: SentConfirmation[];
  let clock: Date;
  let rateLimit: ReturnType<typeof vi.fn<(key: string) => Promise<boolean>>>;
  let deps: Deps;

  const advance = (ms: number) => {
    clock = new Date(clock.getTime() + ms);
  };

  const input = (overrides: Partial<SubscribeInput> = {}): SubscribeInput => ({
    email: "anna@example.com",
    locale: "en",
    consent: true,
    ...overrides,
  });

  const rows = () => db.select().from(waitlist);
  const suppressions = () => db.select().from(waitlistSuppressions);
  const lastSent = () => {
    const last = sent.at(-1);
    if (!last) throw new Error("no email sent");
    return last;
  };

  // One PGlite instance per file (each instance holds a full WASM Postgres; one per
  // test exhausts the heap), emptied before every test.
  beforeAll(async () => {
    db = await createTestDb();
    // Production runs on the Neon HTTP driver, which has no interactive transactions.
    vi.spyOn(db, "transaction").mockImplementation(() => {
      throw new Error("db.transaction() must not be used (Neon HTTP)");
    });
    repo = createWaitlistRepository(db);
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(
      sql`truncate ${waitlist}, ${waitlistSuppressions} cascade`,
    );
    vi.mocked(db.transaction).mockClear();
    sent = [];
    clock = START;
    rateLimit = vi.fn(async () => true);
    const mailer: Mailer = {
      sendConfirmation: async (args) => {
        sent.push(args);
      },
    };
    deps = {
      repo,
      mailer,
      now: () => clock,
      rateLimit,
      emailKey: (email) => hmacHex(email, KEY_SECRET),
      baseUrl: BASE_URL,
    };
  });

  describe("helpers", () => {
    it("normalizes an email by trimming and lower-casing", () => {
      expect(normalizeEmail("  Anna@Example.COM ")).toBe("anna@example.com");
    });

    it("hashes the normalized email with sha256 hex", () => {
      expect(hashEmail(" Anna@Example.COM ")).toBe(sha256("anna@example.com"));
    });

    it("creates a 32-byte base64url token and stores only its sha256 hex", () => {
      const { token, tokenHash } = newToken();
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(tokenHash).toBe(sha256(token));
      expect(hashToken(token)).toBe(tokenHash);
      expect(newToken().token).not.toBe(token);
    });

    it("exposes the waitlist rules", () => {
      expect(WAITLIST_RULES).toEqual({
        tokenTtlHours: 48,
        resendCooldownMinutes: 10,
        maxSendsPer24h: 3,
        purgeUnconfirmedAfterDays: 7,
      });
    });
  });

  describe("subscribe", () => {
    it("stores the same email typed differently as one row (Review Focus 1)", async () => {
      await expect(
        subscribe(input({ email: " Anna@Example.COM " }), deps),
      ).resolves.toEqual({ ok: true });
      advance(MINUTE);
      await subscribe(input({ email: "anna@example.com" }), deps);

      const stored = await rows();
      expect(stored).toHaveLength(1);
      expect(stored[0]?.email).toBe("anna@example.com");
      expect(sent).toHaveLength(1);
      expect(sent[0]?.to).toBe("anna@example.com");
    });

    it("sends one email for two subscribes one second apart (Review Focus 2)", async () => {
      await subscribe(input(), deps);
      advance(1000);
      await expect(subscribe(input(), deps)).resolves.toEqual({ ok: true });

      expect(await rows()).toHaveLength(1);
      expect(sent).toHaveLength(1);
    });

    it("sends one email for two simultaneous subscribes (Review Focus 2)", async () => {
      // PGlite is single-connection, so the two statements run one after the other:
      // this proves the upsert's cooldown condition lets only one caller win. It does
      // not exercise row-lock waits between real connections; that part relies on
      // Postgres semantics (ON CONFLICT DO UPDATE re-checks WHERE on the locked row).
      const results = await Promise.all([
        subscribe(input(), deps),
        subscribe(input({ email: "ANNA@example.com" }), deps),
      ]);

      expect(results).toEqual([{ ok: true }, { ok: true }]);
      expect(await rows()).toHaveLength(1);
      expect(sent).toHaveLength(1);
    });

    it("stores a pending row with a hashed token, expiry and consent version", async () => {
      await subscribe(input({ ipHash: "f".repeat(64) }), deps);

      const [row] = await rows();
      const token = tokenFrom(lastSent().confirmUrl);
      expect(row?.tokenHash).toBe(sha256(token));
      expect(JSON.stringify(row)).not.toContain(token);
      expect(row?.tokenExpiresAt).toEqual(
        new Date(START.getTime() + WAITLIST_RULES.tokenTtlHours * HOUR),
      );
      expect(row?.confirmedAt).toBeNull();
      expect(row?.consentTextVersion).toBe(CONSENT_TEXT_VERSION);
      expect(row?.ipHash).toBe("f".repeat(64));
      expect(row?.createdAt).toEqual(START);
      expect(row?.lastSentAt).toEqual(START);
      expect(row?.sends24h).toBe(1);
    });

    it("builds localized confirm and unsubscribe links sharing one token", async () => {
      await subscribe(input({ locale: "it" }), deps);

      const email = lastSent();
      expect(email.locale).toBe("it");
      const token = tokenFrom(email.confirmUrl);
      expect(email.confirmUrl).toBe(
        `${BASE_URL}/it/waitlist/confirm?token=${token}`,
      );
      expect(email.unsubscribeUrl).toBe(
        `${BASE_URL}/it/waitlist/unsubscribe?token=${token}`,
      );
    });

    it("sends a second email with a new token after the 10-minute cooldown", async () => {
      await subscribe(input(), deps);
      const firstToken = tokenFrom(lastSent().confirmUrl);
      advance(11 * MINUTE);
      await subscribe(input(), deps);

      expect(sent).toHaveLength(2);
      const secondToken = tokenFrom(lastSent().confirmUrl);
      expect(secondToken).not.toBe(firstToken);
      // The new token replaces the old one.
      await expect(confirm(firstToken, deps)).resolves.toBe("invalid");
      await expect(confirm(secondToken, deps)).resolves.toBe("confirmed");
    });

    it("allows a resend exactly 10 minutes after the last send", async () => {
      await subscribe(input(), deps);
      advance(10 * MINUTE - 1);
      await subscribe(input(), deps);
      expect(sent).toHaveLength(1);

      advance(1);
      await subscribe(input(), deps);
      expect(sent).toHaveLength(2);
    });

    it("strips trailing slashes from baseUrl when building links", async () => {
      await subscribe(input(), { ...deps, baseUrl: `${BASE_URL}//` });

      const email = lastSent();
      const token = tokenFrom(email.confirmUrl);
      expect(email.confirmUrl).toBe(
        `${BASE_URL}/en/waitlist/confirm?token=${token}`,
      );
      expect(email.unsubscribeUrl).toBe(
        `${BASE_URL}/en/waitlist/unsubscribe?token=${token}`,
      );
    });

    it("silently skips a fourth send inside 24 hours", async () => {
      for (let i = 0; i < 4; i += 1) {
        await expect(subscribe(input(), deps)).resolves.toEqual({ ok: true });
        advance(11 * MINUTE);
      }

      expect(sent).toHaveLength(3);
      expect((await rows())[0]?.sends24h).toBe(3);
    });

    it("resets the 24-hour send window", async () => {
      for (let i = 0; i < 4; i += 1) {
        await subscribe(input(), deps);
        advance(11 * MINUTE);
      }
      expect(sent).toHaveLength(3);

      clock = new Date(START.getTime() + 24 * HOUR + MINUTE);
      await subscribe(input(), deps);

      expect(sent).toHaveLength(4);
      const [row] = await rows();
      expect(row?.sends24h).toBe(1);
      expect(row?.sendsWindowStart).toEqual(clock);
    });

    it("resets the send window exactly 24 hours after it started", async () => {
      for (let i = 0; i < 3; i += 1) {
        await subscribe(input(), deps);
        advance(11 * MINUTE);
      }
      clock = new Date(START.getTime() + 24 * HOUR - 1);
      await subscribe(input(), deps);
      expect(sent).toHaveLength(3);

      clock = new Date(START.getTime() + 24 * HOUR);
      await subscribe(input(), deps);
      expect(sent).toHaveLength(4);
      expect((await rows())[0]?.sends24h).toBe(1);
    });

    it("sends no email when the address is already confirmed", async () => {
      await subscribe(input(), deps);
      await confirm(tokenFrom(lastSent().confirmUrl), deps);
      advance(HOUR);

      await expect(subscribe(input(), deps)).resolves.toEqual({ ok: true });
      expect(sent).toHaveLength(1);
      expect((await rows())[0]?.confirmedAt).toEqual(START);
    });

    it("accepts a filled honeypot silently without storing or sending", async () => {
      await expect(
        subscribe(input({ honeypot: "https://spam.example" }), deps),
      ).resolves.toEqual({ ok: true });

      expect(await rows()).toHaveLength(0);
      expect(sent).toHaveLength(0);
    });

    it("requires consent", async () => {
      await expect(subscribe(input({ consent: false }), deps)).resolves.toEqual(
        { ok: false, error: "consent_required" },
      );
      expect(await rows()).toHaveLength(0);
      expect(sent).toHaveLength(0);
    });

    it.each([
      ["malformed", "not-an-email"],
      ["empty", "   "],
      ["non-ASCII", "anna@exämple.com"],
      [
        "longer than 254 characters",
        `${"a".repeat(64)}@${"b".repeat(186)}.com`,
      ],
    ])("rejects a %s email as invalid_email", async (_label, email) => {
      await expect(subscribe(input({ email }), deps)).resolves.toEqual({
        ok: false,
        error: "invalid_email",
      });
      expect(await rows()).toHaveLength(0);
      expect(sent).toHaveLength(0);
    });

    it("returns rate_limited when the limiter refuses, storing nothing", async () => {
      rateLimit.mockResolvedValue(false);

      await expect(subscribe(input(), deps)).resolves.toEqual({
        ok: false,
        error: "rate_limited",
      });
      expect(await rows()).toHaveLength(0);
      expect(sent).toHaveLength(0);
    });

    it("rate-limits by keyed email hash and IP hash, never the raw address", async () => {
      await subscribe(
        input({ email: " Anna@Example.COM ", ipHash: "abc123" }),
        deps,
      );

      const keys = rateLimit.mock.calls.map(([key]) => key);
      expect(keys).toEqual(
        expect.arrayContaining([
          `email:${hmacHex("anna@example.com", KEY_SECRET)}`,
          "ip:abc123",
        ]),
      );
      // Not the plain (unkeyed) sha256 that anyone could recompute.
      expect(keys).not.toContain(`email:${hashEmail("anna@example.com")}`);
      expect(keys.join(" ")).not.toContain("anna@example.com");
    });

    it("checks the IP key first, so a refused IP does not use up the email quota", async () => {
      rateLimit.mockImplementation(async (key) => !key.startsWith("ip:"));

      await expect(
        subscribe(input({ ipHash: "abc123" }), deps),
      ).resolves.toEqual({ ok: false, error: "rate_limited" });
      expect(rateLimit.mock.calls.map(([key]) => key)).toEqual(["ip:abc123"]);
    });

    it("stores allowed optional answers and nulls anything else", async () => {
      await subscribe(
        input({ nextCity: "lisbon", travelParty: "family" }),
        deps,
      );
      await subscribe(
        input({
          email: "bruno@example.com",
          nextCity: "atlantis",
          travelParty: "pirates",
        }),
        deps,
      );

      const anna = await db
        .select()
        .from(waitlist)
        .where(eq(waitlist.email, "anna@example.com"));
      const bruno = await db
        .select()
        .from(waitlist)
        .where(eq(waitlist.email, "bruno@example.com"));
      expect(anna[0]).toMatchObject({
        nextCity: "lisbon",
        travelParty: "family",
      });
      expect(bruno[0]).toMatchObject({ nextCity: null, travelParty: null });
    });

    it("lets a suppressed address subscribe again; only confirm lifts the suppression", async () => {
      await subscribe(input(), deps);
      await unsubscribe(tokenFrom(lastSent().unsubscribeUrl), deps);
      expect(await suppressions()).toHaveLength(1);

      advance(MINUTE);
      await subscribe(input(), deps);
      expect(await rows()).toHaveLength(1);
      expect(sent).toHaveLength(2);
      expect(await suppressions()).toHaveLength(1);

      await expect(
        confirm(tokenFrom(lastSent().confirmUrl), deps),
      ).resolves.toBe("confirmed");
      expect(await suppressions()).toHaveLength(0);
    });
  });

  describe("confirm", () => {
    it("confirms a valid token and sets confirmedAt", async () => {
      await subscribe(input(), deps);
      advance(HOUR);

      await expect(
        confirm(tokenFrom(lastSent().confirmUrl), deps),
      ).resolves.toBe("confirmed");
      expect((await rows())[0]?.confirmedAt).toEqual(clock);
    });

    it("drops the IP hash once the address is confirmed (data minimisation)", async () => {
      await subscribe(input({ ipHash: "abc123" }), deps);
      expect((await rows())[0]?.ipHash).toBe("abc123");

      await confirm(tokenFrom(lastSent().confirmUrl), deps);
      expect((await rows())[0]?.ipHash).toBeNull();
    });

    it("returns already_confirmed when the link is clicked twice", async () => {
      await subscribe(input(), deps);
      const token = tokenFrom(lastSent().confirmUrl);
      await confirm(token, deps);

      await expect(confirm(token, deps)).resolves.toBe("already_confirmed");
    });

    it("returns already_confirmed even after the token TTL passed", async () => {
      await subscribe(input(), deps);
      const token = tokenFrom(lastSent().confirmUrl);
      await confirm(token, deps);
      advance(72 * HOUR);

      await expect(confirm(token, deps)).resolves.toBe("already_confirmed");
    });

    it("returns expired after 49 hours", async () => {
      await subscribe(input(), deps);
      advance(49 * HOUR);

      await expect(
        confirm(tokenFrom(lastSent().confirmUrl), deps),
      ).resolves.toBe("expired");
      expect((await rows())[0]?.confirmedAt).toBeNull();
    });

    it("returns expired exactly 48 hours after the send", async () => {
      await subscribe(input(), deps);
      const token = tokenFrom(lastSent().confirmUrl);
      advance(48 * HOUR);

      await expect(confirm(token, deps)).resolves.toBe("expired");
    });

    it("still confirms one millisecond before the 48-hour expiry", async () => {
      await subscribe(input(), deps);
      const token = tokenFrom(lastSent().confirmUrl);
      advance(48 * HOUR - 1);

      await expect(confirm(token, deps)).resolves.toBe("confirmed");
    });

    it.each([
      ["unknown", newToken().token],
      ["malformed", "not a token"],
      ["empty", ""],
    ])("returns invalid for an %s token", async (_label, token) => {
      await subscribe(input(), deps);

      await expect(confirm(token, deps)).resolves.toBe("invalid");
    });

    it("returns invalid after unsubscribing (Review Focus 3)", async () => {
      await subscribe(input(), deps);
      const token = tokenFrom(lastSent().confirmUrl);
      await unsubscribe(token, deps);

      await expect(confirm(token, deps)).resolves.toBe("invalid");
    });
  });

  describe("unsubscribe", () => {
    it("deletes the row and stores only the email hash", async () => {
      await subscribe(input(), deps);

      await expect(
        unsubscribe(tokenFrom(lastSent().unsubscribeUrl), deps),
      ).resolves.toBe("unsubscribed");
      expect(await rows()).toHaveLength(0);
      const stored = await suppressions();
      expect(stored.map((s) => s.emailHash)).toEqual([
        hashEmail("anna@example.com"),
      ]);
    });

    it("works for a confirmed address after the token TTL", async () => {
      await subscribe(input(), deps);
      const token = tokenFrom(lastSent().unsubscribeUrl);
      await confirm(token, deps);
      advance(30 * 24 * HOUR);

      await expect(unsubscribe(token, deps)).resolves.toBe("unsubscribed");
      expect(await rows()).toHaveLength(0);
    });

    it("returns invalid for an unknown token and for a second click", async () => {
      await subscribe(input(), deps);
      const token = tokenFrom(lastSent().unsubscribeUrl);

      await expect(unsubscribe(newToken().token, deps)).resolves.toBe(
        "invalid",
      );
      await unsubscribe(token, deps);
      await expect(unsubscribe(token, deps)).resolves.toBe("invalid");
      expect(await suppressions()).toHaveLength(1);
    });

    it("deletes the row and stores the hash in one repository call", async () => {
      const { tokenHash } = newToken();
      await db.insert(waitlist).values({
        email: "anna@example.com",
        locale: "en",
        tokenHash,
        tokenExpiresAt: new Date(START.getTime() + 48 * HOUR),
        consentTextVersion: CONSENT_TEXT_VERSION,
      });
      // Already suppressed once before: the insert must not conflict.
      await db
        .insert(waitlistSuppressions)
        .values({ emailHash: hashEmail("anna@example.com") });

      await expect(repo.unsubscribeByTokenHash(tokenHash)).resolves.toBe(true);
      expect(await rows()).toHaveLength(0);
      expect((await suppressions()).map((s) => s.emailHash)).toEqual([
        hashEmail("anna@example.com"),
      ]);
      expect(db.transaction).not.toHaveBeenCalled();
    });
  });

  describe("repository errors", () => {
    const email = "leaky@example.com";
    const { tokenHash } = newToken();
    const claim = (
      overrides: Partial<ClaimSendInput> = {},
    ): ClaimSendInput => ({
      email,
      locale: "en",
      nextCity: null,
      travelParty: null,
      tokenHash,
      tokenExpiresAt: new Date(START.getTime() + 48 * HOUR),
      consentTextVersion: CONSENT_TEXT_VERSION,
      ipHash: "e".repeat(64),
      now: START,
      cooldownCutoff: START,
      windowCutoff: START,
      maxSendsPerWindow: 3,
      ...overrides,
    });

    async function caught(promise: Promise<unknown>): Promise<Error> {
      try {
        await promise;
      } catch (error) {
        return error as Error;
      }
      throw new Error("expected a rejection");
    }

    it("rethrows database errors without the email, token hash or params", async () => {
      // Check violation: locale outside en/it.
      const error = await caught(
        repo.claimSend(claim({ locale: "fr" as "en" })),
      );

      expect(error.message).toBe("waitlist_db_error");
      expect(error.cause).toEqual({ code: "23514" });
      const serialized = `${error.message} ${error.stack ?? ""} ${JSON.stringify(error.cause)}`;
      expect(serialized).not.toContain(email);
      expect(serialized).not.toContain(tokenHash);
      expect(serialized).not.toContain("e".repeat(64));
    });

    it("rejects two rows with the same token hash", async () => {
      await repo.claimSend(claim());

      const error = await caught(
        repo.claimSend(claim({ email: "other@example.com" })),
      );
      expect(error.message).toBe("waitlist_db_error");
      expect(error.cause).toEqual({ code: "23505" }); // unique_violation
      expect(JSON.stringify(error.cause)).not.toContain(tokenHash);
    });
  });

  describe("purgeUnconfirmed", () => {
    it("deletes only pending rows older than 7 days", async () => {
      await subscribe(input({ email: "old-pending@example.com" }), deps);
      await subscribe(input({ email: "old-confirmed@example.com" }), deps);
      await confirm(tokenFrom(lastSent().confirmUrl), deps);
      advance(3 * 24 * HOUR);
      await subscribe(input({ email: "new-pending@example.com" }), deps);
      clock = new Date(START.getTime() + 7 * 24 * HOUR + MINUTE);

      await expect(purgeUnconfirmed(deps)).resolves.toBe(1);
      const remaining = (await rows()).map((r) => r.email).sort();
      expect(remaining).toEqual([
        "new-pending@example.com",
        "old-confirmed@example.com",
      ]);
      expect(db.transaction).not.toHaveBeenCalled();
    });
  });
});
