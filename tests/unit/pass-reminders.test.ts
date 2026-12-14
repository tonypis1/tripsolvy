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
import { entitlements, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  sendReceiptEmail,
  sendWelcomeEmail,
  syncPassReminders,
  turnOffPassReminders,
  type NotifyDeps,
} from "@/server/email/notify";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const NOW = new Date("2027-01-05T10:00:00Z");
const HOUR = 3_600_000;

describe("transactional email triggers (PGlite)", () => {
  let db: Db;
  let userId: string;
  let mailer: {
    sendWelcome: ReturnType<typeof vi.fn>;
    sendReceipt: ReturnType<typeof vi.fn>;
    schedulePassExpiring: ReturnType<typeof vi.fn>;
    cancelScheduled: ReturnType<typeof vi.fn>;
  };
  let deps: NotifyDeps;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${users} cascade`);
    const [user] = await db
      .insert(users)
      .values({ clerkUserId: "user_mail", locale: "it" })
      .returning();
    userId = user!.id;
    let next = 0;
    mailer = {
      sendWelcome: vi.fn(async () => {}),
      sendReceipt: vi.fn(async () => {}),
      schedulePassExpiring: vi.fn(async () => `em_${++next}`),
      cancelScheduled: vi.fn(async () => {}),
    };
    deps = {
      db,
      mailer: mailer as unknown as NotifyDeps["mailer"],
      resolveEmail: async (clerkUserId) =>
        clerkUserId === "user_mail" ? "ada@example.com" : null,
      siteUrl: "https://example.com",
      now: () => NOW,
    };
  });

  async function tripPass(values: Partial<typeof entitlements.$inferInsert>) {
    const [row] = await db
      .insert(entitlements)
      .values({
        userId,
        kind: "trip_pass",
        startsAt: new Date(NOW.getTime() - 2 * HOUR),
        activatedAt: new Date(NOW.getTime() - HOUR),
        expiresAt: new Date(NOW.getTime() + 71 * HOUR),
        cityCode: "lisbon",
        livemode: false,
        stripeRef: "pi_1",
        ...values,
      })
      .returning();
    return row!;
  }

  async function reminderOf(id: string) {
    const [row] = await db
      .select({ reminder: entitlements.reminderEmailId })
      .from(entitlements)
      .where(eq(entitlements.id, id));
    return row!.reminder;
  }

  it("schedules one reminder for an activated Trip Pass and stores its id", async () => {
    const pass = await tripPass({});
    await syncPassReminders(userId, deps);
    expect(mailer.schedulePassExpiring).toHaveBeenCalledTimes(1);
    expect(mailer.schedulePassExpiring).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "ada@example.com",
        locale: "it",
        city: "lisbon",
        expiresAt: pass.expiresAt,
        appUrl: "https://example.com/it/app",
        optOutUrl: "https://example.com/it/app/account/reminders",
      }),
    );
    expect(await reminderOf(pass.id)).toBe("em_1");

    await syncPassReminders(userId, deps);
    expect(mailer.schedulePassExpiring).toHaveBeenCalledTimes(1);
  });

  it("schedules nothing when the user turned pass reminders off", async () => {
    await db
      .update(users)
      .set({ passReminders: false })
      .where(eq(users.id, userId));
    await tripPass({});
    await syncPassReminders(userId, deps);
    expect(mailer.schedulePassExpiring).not.toHaveBeenCalled();
  });

  it("schedules nothing for an unused pass or one ending within 6 hours", async () => {
    await tripPass({ activatedAt: null });
    await tripPass({ expiresAt: new Date(NOW.getTime() + 5 * HOUR) });
    await syncPassReminders(userId, deps);
    expect(mailer.schedulePassExpiring).not.toHaveBeenCalled();
  });

  it("cancels the reminder of a revoked pass", async () => {
    const pass = await tripPass({ reminderEmailId: "em_old", revokedAt: NOW });
    await syncPassReminders(userId, deps);
    expect(mailer.cancelScheduled).toHaveBeenCalledWith("em_old");
    expect(await reminderOf(pass.id)).toBeNull();
  });

  it("cancels the reminder of a pass made fresh again by a refunded first request", async () => {
    const pass = await tripPass({
      reminderEmailId: "em_old",
      activatedAt: null,
    });
    await syncPassReminders(userId, deps);
    expect(mailer.cancelScheduled).toHaveBeenCalledWith("em_old");
    expect(await reminderOf(pass.id)).toBeNull();
  });

  it("the opt-out turns reminders off and cancels the scheduled one", async () => {
    const pass = await tripPass({ reminderEmailId: "em_old" });
    await turnOffPassReminders(userId, deps);
    expect(mailer.cancelScheduled).toHaveBeenCalledWith("em_old");
    expect(await reminderOf(pass.id)).toBeNull();
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    expect(user!.passReminders).toBe(false);
  });

  it("sends the welcome and the receipt in the user's language", async () => {
    await sendWelcomeEmail(userId, deps);
    expect(mailer.sendWelcome).toHaveBeenCalledWith({
      to: "ada@example.com",
      locale: "it",
      appUrl: "https://example.com/it/app",
    });
    await sendReceiptEmail(userId, "check_pack", deps);
    expect(mailer.sendReceipt).toHaveBeenCalledWith({
      to: "ada@example.com",
      locale: "it",
      product: "check_pack",
      amountEur: 2.99,
      appUrl: "https://example.com/it/app",
    });
  });

  it("sends nothing when the account has no email address", async () => {
    const [other] = await db
      .insert(users)
      .values({ clerkUserId: "user_no_email", locale: "en" })
      .returning();
    await sendWelcomeEmail(other!.id, deps);
    await sendReceiptEmail(other!.id, "annual", deps);
    expect(mailer.sendWelcome).not.toHaveBeenCalled();
    expect(mailer.sendReceipt).not.toHaveBeenCalled();
  });
});
