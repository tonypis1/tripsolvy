import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { eq, sql } from "drizzle-orm";
import { budgetState } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { levelFor } from "@/server/budget/levels";
import { addSpend, currentLevel, setCeiling } from "@/server/budget/service";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const NOW = new Date("2026-12-10T08:00:00Z");

describe("levelFor", () => {
  it("maps spend against the ceiling", () => {
    expect(levelFor(0, 150)).toBe("ok");
    expect(levelFor(74.9, 150)).toBe("ok");
    expect(levelFor(75, 150)).toBe("warn50");
    expect(levelFor(119.99, 150)).toBe("warn50");
    expect(levelFor(120, 150)).toBe("warn80");
    expect(levelFor(149.99, 150)).toBe("warn80");
    expect(levelFor(150, 150)).toBe("free_paused");
    expect(levelFor(179.99, 150)).toBe("free_paused");
    expect(levelFor(180, 150)).toBe("all_paused");
    expect(levelFor(500, 150)).toBe("all_paused");
    // Exact boundaries where float multiplication would fall just short.
    expect(levelFor(49.55, 99.1)).toBe("warn50");
    expect(levelFor(64.24, 80.3)).toBe("warn80");
    expect(levelFor(64.23999, 80.3)).toBe("warn50");
  });
});

describe("budget service (PGlite)", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.delete(budgetState);
  });

  function setup() {
    const sendBudgetAlert = vi.fn(
      async (_args: {
        to: string;
        level: string;
        spentEur: number;
        ceilingEur: number;
      }) => {},
    );
    return {
      sendBudgetAlert,
      deps: {
        db,
        mailer: { sendBudgetAlert },
        alertTo: "founder@example.com",
      },
    };
  }

  it("creates the month row on first read, at level ok", async () => {
    expect(await currentLevel(NOW, db)).toBe("ok");
    const [row] = await db.select().from(budgetState);
    expect(row).toMatchObject({ month: "2026-12", alertedLevel: "ok" });
    expect(Number(row!.spentEur)).toBe(0);
    expect(Number(row!.ceilingEur)).toBe(150);
  });

  // PGlite serialises statements: this proves the conditional SQL refuses the stale
  // path (each level advances once), not real interleaving on Neon.
  it("20 overlapping addSpend(4) calls from 70 send exactly one warn50 and one warn80", async () => {
    await db.insert(budgetState).values({ month: "2026-12", spentEur: "70" });
    const { deps, sendBudgetAlert } = setup();
    await Promise.all(Array.from({ length: 20 }, () => addSpend(4, NOW, deps)));
    const levels = sendBudgetAlert.mock.calls.map((call) => call[0].level);
    expect(levels.filter((l) => l === "warn50")).toHaveLength(1);
    expect(levels.filter((l) => l === "warn80")).toHaveLength(1);
    expect(levels.filter((l) => l === "free_paused")).toHaveLength(1);
    expect(levels).toHaveLength(3);
    const [row] = await db.select().from(budgetState);
    expect(Number(row!.spentEur)).toBe(150);
    expect(row!.alertedLevel).toBe("free_paused");
  });

  it("a call crossing two levels sends one email, for the highest", async () => {
    await db.insert(budgetState).values({ month: "2026-12", spentEur: "70" });
    const { deps, sendBudgetAlert } = setup();
    expect(await addSpend(55, NOW, deps)).toBe("warn80");
    expect(sendBudgetAlert).toHaveBeenCalledTimes(1);
    expect(sendBudgetAlert).toHaveBeenCalledWith({
      to: "founder@example.com",
      level: "warn80",
      spentEur: 125,
      ceilingEur: 150,
    });
  });

  it("does not email again at the same level, nor below the alerted one", async () => {
    const { deps, sendBudgetAlert } = setup();
    await addSpend(80, NOW, deps); // warn50
    await addSpend(1, NOW, deps);
    await addSpend(1, NOW, deps);
    expect(sendBudgetAlert).toHaveBeenCalledTimes(1);
    // Raising the ceiling lowers the computed level, but never re-alerts.
    await setCeiling(1000, NOW, db);
    expect(await addSpend(1, NOW, deps)).toBe("ok");
    expect(sendBudgetAlert).toHaveBeenCalledTimes(1);
  });

  it("still records the spend when the email fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = {
      db,
      mailer: {
        sendBudgetAlert: vi.fn(async () => {
          throw new Error("boom founder@example.com");
        }),
      },
      alertTo: "founder@example.com",
    };
    expect(await addSpend(100, NOW, failing)).toBe("warn50");
    const [row] = await db.select().from(budgetState);
    expect(Number(row!.spentEur)).toBe(100);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]![0])).not.toContain("founder@");
    error.mockRestore();
  });

  it("the gate and the alerts agree at exactly 50% and 80% of an odd ceiling", async () => {
    const { deps, sendBudgetAlert } = setup();
    await setCeiling(99.1, NOW, db);
    expect(await addSpend(49.55, NOW, deps)).toBe("warn50");
    expect(await currentLevel(NOW, db)).toBe("warn50");
    expect(sendBudgetAlert).toHaveBeenLastCalledWith(
      expect.objectContaining({ level: "warn50" }),
    );

    await db.delete(budgetState);
    await setCeiling(80.3, NOW, db);
    expect(await addSpend(64.24, NOW, deps)).toBe("warn80");
    expect(await currentLevel(NOW, db)).toBe("warn80");
    expect(sendBudgetAlert).toHaveBeenLastCalledWith(
      expect.objectContaining({ level: "warn80" }),
    );
  });

  it("rejects a negative or non-finite amount", async () => {
    const { deps } = setup();
    await expect(addSpend(-1, NOW, deps)).rejects.toThrow();
    await expect(addSpend(Number.NaN, NOW, deps)).rejects.toThrow();
  });

  it("a new month starts at ok with the stored ceiling carried forward", async () => {
    const { deps } = setup();
    await setCeiling(200, NOW, db);
    await addSpend(250, NOW, deps); // 125%: all_paused in December
    expect(await currentLevel(NOW, db)).toBe("all_paused");
    const january = new Date("2027-01-02T08:00:00Z");
    expect(await currentLevel(january, db)).toBe("ok");
    const rows = await db
      .select()
      .from(budgetState)
      .where(eq(budgetState.month, "2027-01"));
    expect(Number(rows[0]!.ceilingEur)).toBe(200);
    expect(Number(rows[0]!.spentEur)).toBe(0);
    expect(rows[0]!.alertedLevel).toBe("ok");
    // A new month alerts again.
    const { deps: deps2, sendBudgetAlert } = setup();
    await addSpend(100, january, deps2);
    expect(sendBudgetAlert).toHaveBeenCalledTimes(1);
  });

  it("uses the UTC month", async () => {
    await currentLevel(new Date("2026-12-31T23:59:59Z"), db);
    await currentLevel(new Date("2027-01-01T00:00:00Z"), db);
    const months = (await db.select().from(budgetState)).map((r) => r.month);
    expect(months.sort()).toEqual(["2026-12", "2027-01"]);
  });

  it("setCeiling validates a positive number", async () => {
    await expect(setCeiling(0, NOW, db)).rejects.toThrow();
    await expect(setCeiling(-5, NOW, db)).rejects.toThrow();
    await expect(setCeiling(Number.NaN, NOW, db)).rejects.toThrow();
  });
});
