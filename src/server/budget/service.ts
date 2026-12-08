import { sql, type SQL } from "drizzle-orm";
import type { Db } from "@/server/db/types";
import type { AppMailer } from "@/server/email/mailer";
import { logError } from "@/server/log";
import { BUDGET_LEVELS, levelRank, type BudgetLevel } from "./levels";

/** Ceiling for the very first month, before any founder decision. Later months carry the stored one forward. */
export const DEFAULT_CEILING_EUR = 150;

type Rows<T> = { rows: T[] };

export type BudgetSnapshot = {
  month: string;
  spentEur: number;
  ceilingEur: number;
  alertedLevel: BudgetLevel;
  level: BudgetLevel;
};

/** UTC calendar month key, e.g. `2026-12`. */
export function monthKey(now: Date): string {
  return now.toISOString().slice(0, 7);
}

function parseLevel(value: string): BudgetLevel {
  return (BUDGET_LEVELS as readonly string[]).includes(value)
    ? (value as BudgetLevel)
    : "ok";
}

// SQL twins of levelRank() and levelFor(). The level is always computed here, in
// numeric arithmetic (exact at the stored scale): inside the atomic statement for the
// alerts, and on read for the gate, so both agree to the cent.
const rankSql = (level: SQL) => sql`(case ${level}
  when 'warn50' then 1 when 'warn80' then 2 when 'free_paused' then 3
  when 'all_paused' then 4 else 0 end)`;

const levelSql = (spent: SQL, ceiling: SQL) => sql`(case
    when ${spent} * 100 >= ${ceiling} * 120 then 'all_paused'
    when ${spent} * 100 >= ${ceiling} * 100 then 'free_paused'
    when ${spent} * 100 >= ${ceiling} * 80 then 'warn80'
    when ${spent} * 100 >= ${ceiling} * 50 then 'warn50'
    else 'ok' end)`;

/**
 * Creates the month row if missing. A new month starts at level `ok`, nothing
 * spent, and the previous month's ceiling carried forward (the hard default only
 * for the very first month). Idempotent and race-safe (`on conflict do nothing`).
 */
async function ensureMonth(now: Date, db: Db): Promise<string> {
  const month = monthKey(now);
  await db.execute(sql`
    insert into budget_state (month, ceiling_eur)
    values (${month}::text, coalesce(
      (select ceiling_eur from budget_state
        where month < ${month}::text order by month desc limit 1),
      ${DEFAULT_CEILING_EUR}::numeric))
    on conflict (month) do nothing
  `);
  return month;
}

/** Reads the current month (creating its row on first read). */
export async function getBudget(now: Date, db: Db): Promise<BudgetSnapshot> {
  const month = await ensureMonth(now, db);
  const result = (await db.execute(sql`
    select spent_eur::float8 as spent, ceiling_eur::float8 as ceiling, alerted_level,
      ${levelSql(sql`spent_eur`, sql`ceiling_eur`)} as level
    from budget_state where month = ${month}::text
  `)) as unknown as Rows<{
    spent: number;
    ceiling: number;
    alerted_level: string;
    level: string;
  }>;
  const row = result.rows[0];
  if (!row) throw new Error("budget_state row missing");
  return {
    month,
    spentEur: Number(row.spent),
    ceilingEur: Number(row.ceiling),
    alertedLevel: parseLevel(row.alerted_level),
    level: parseLevel(row.level),
  };
}

/** The current budget level. Callers gate paid work on it before reserving credits. */
export async function currentLevel(now: Date, db: Db): Promise<BudgetLevel> {
  return (await getBudget(now, db)).level;
}

/**
 * Founder decision only (record it in docs/DECISIONS.md). Applies to the current
 * month and, by carry-forward, to the following ones.
 */
export async function setCeiling(
  eur: number,
  now: Date,
  db: Db,
): Promise<void> {
  if (!Number.isFinite(eur) || eur <= 0 || eur >= 100_000_000) {
    throw new Error("The ceiling must be a positive number of euros");
  }
  const month = await ensureMonth(now, db);
  await db.execute(sql`
    update budget_state set ceiling_eur = ${eur}::numeric where month = ${month}::text
  `);
}

export type AddSpendDeps = {
  db: Db;
  mailer: Pick<AppMailer, "sendBudgetAlert">;
  /** Founder alert address (`FOUNDER_ALERT_EMAIL`). */
  alertTo: string;
};

/**
 * Records a paid call's cost and returns the resulting level. Later AI tasks call it
 * after every paid call.
 *
 * Two statements: `ensureMonth` (idempotent row creation), then ONE atomic UPDATE that
 * increments the spend and advances `alerted_level` only upwards. The row is locked by
 * the `for update` subquery, so concurrent calls serialise and see each other's
 * result (no `db.transaction()`: Neon HTTP has none). The subquery also yields the
 * previous alerted level, which is what makes "send exactly once per level" possible:
 * the email goes out only if this very statement advanced the level.
 *
 * If one call crosses several levels (70 -> 125), a single email goes out, for the
 * highest new level: the founder wants the current state, not a burst of mails.
 *
 * A failed send is logged (name + code only) and never thrown: the spend is recorded.
 */
export async function addSpend(
  eur: number,
  now: Date,
  deps: AddSpendDeps,
): Promise<BudgetLevel> {
  if (!Number.isFinite(eur) || eur < 0) {
    throw new Error("The spend must be a non-negative number of euros");
  }
  const month = await ensureMonth(now, deps.db);
  const newSpent = sql`(o.spent_eur + ${eur}::numeric)`;
  const newLevel = levelSql(newSpent, sql`o.ceiling_eur`);
  const result = (await deps.db.execute(sql`
    update budget_state b set
      spent_eur = ${newSpent},
      alerted_level = case
        when ${rankSql(newLevel)} > ${rankSql(sql`o.alerted_level`)}
        then ${newLevel} else o.alerted_level end
    from (
      select month, spent_eur, ceiling_eur, alerted_level
      from budget_state where month = ${month}::text for update
    ) o
    where b.month = o.month
    returning o.alerted_level as previous_level, b.alerted_level as alerted_level,
      b.spent_eur::float8 as spent, b.ceiling_eur::float8 as ceiling,
      ${levelSql(sql`b.spent_eur`, sql`b.ceiling_eur`)} as level
  `)) as unknown as Rows<{
    previous_level: string;
    alerted_level: string;
    spent: number;
    ceiling: number;
    level: string;
  }>;
  const row = result.rows[0];
  if (!row) throw new Error("budget_state row missing");

  const spentEur = Number(row.spent);
  const ceilingEur = Number(row.ceiling);
  const alerted = parseLevel(row.alerted_level);
  if (levelRank(alerted) > levelRank(parseLevel(row.previous_level))) {
    try {
      await deps.mailer.sendBudgetAlert({
        to: deps.alertTo,
        level: alerted as Exclude<BudgetLevel, "ok">,
        spentEur,
        ceilingEur,
      });
    } catch (error) {
      logError("budget", "founder alert failed", error);
    }
  }
  return parseLevel(row.level);
}
