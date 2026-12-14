// Beta stats for the founder (Task 23): one row per UTC day, from the database only
// (no analytics, no personal data). Used by `pnpm admin:stats --since YYYY-MM-DD`.
import { sql } from "drizzle-orm";
import type { Db } from "@/server/db/types";

type Deps = { db: Db; now: () => Date };
type Products = { trip_pass: number; check_pack: number; annual: number };

export type DayStats = {
  day: string;
  /** Accounts created that day. */
  users: number;
  invitesRedeemed: number;
  /** Now and Check requests that were served (refused ones excluded). */
  now: number;
  check: number;
  /** Requests refunded (failed AI or provider after the credit was taken). */
  refunds: number;
  thumbsUp: number;
  thumbsDown: number;
  /** Refused for no credit, a pass for another city, or fair use: a paywall shown. */
  paywallViews: number;
  /** Paid test purchases by product. */
  purchases: Products;
  /** AI and Places cost of that day's requests. */
  spendEur: number;
};

export type BetaStats = {
  days: DayStats[];
  budget: { month: string; spentEur: number; ceilingEur: number } | null;
};

type Rows<T> = { rows: T[] };

const day = (date: Date) => date.toISOString().slice(0, 10);

export async function loadBetaStats(
  since: Date,
  deps: Deps,
): Promise<BetaStats> {
  const from = day(since);
  const to = day(deps.now());
  const result = (await deps.db.execute(sql`
    with days as (
      select generate_series(${from}::date, ${to}::date, interval '1 day')::date as d
    )
    select to_char(days.d, 'YYYY-MM-DD') as day,
      (select count(*)::int from users
        where (created_at at time zone 'UTC')::date = days.d) as users,
      (select count(*)::int from invites
        where (redeemed_at at time zone 'UTC')::date = days.d) as invites,
      (select count(*)::int from requests
        where kind = 'now' and status <> 'refused'
          and (created_at at time zone 'UTC')::date = days.d) as now,
      (select count(*)::int from requests
        where kind = 'check' and status <> 'refused'
          and (created_at at time zone 'UTC')::date = days.d) as "check",
      (select count(*)::int from requests
        where status = 'refunded'
          and (created_at at time zone 'UTC')::date = days.d) as refunds,
      (select count(*)::int from requests
        where feedback = 'up'
          and (created_at at time zone 'UTC')::date = days.d) as up,
      (select count(*)::int from requests
        where feedback = 'down'
          and (created_at at time zone 'UTC')::date = days.d) as down,
      (select count(*)::int from requests
        where status = 'refused'
          and result->>'refusal' in ('no_credit', 'pass_other_city', 'fair_use')
          and (created_at at time zone 'UTC')::date = days.d) as paywall,
      (select count(*)::int from purchases
        where product = 'trip_pass' and status = 'paid'
          and (created_at at time zone 'UTC')::date = days.d) as trip_pass,
      (select count(*)::int from purchases
        where product = 'check_pack' and status = 'paid'
          and (created_at at time zone 'UTC')::date = days.d) as check_pack,
      (select count(*)::int from purchases
        where product = 'annual' and status = 'paid'
          and (created_at at time zone 'UTC')::date = days.d) as annual,
      (select coalesce(sum(coalesce(ai_cost_eur, 0) + coalesce(places_cost_eur, 0)), 0)::float8
        from requests
        where (created_at at time zone 'UTC')::date = days.d) as spend
    from days
    order by days.d
  `)) as unknown as Rows<{
    day: string;
    users: number;
    invites: number;
    now: number;
    check: number;
    refunds: number;
    up: number;
    down: number;
    paywall: number;
    trip_pass: number;
    check_pack: number;
    annual: number;
    spend: number;
  }>;

  const month = to.slice(0, 7);
  const budget = (await deps.db.execute(sql`
    select spent_eur::float8 as spent, ceiling_eur::float8 as ceiling
    from budget_state where month = ${month}
  `)) as unknown as Rows<{ spent: number; ceiling: number }>;
  const row = budget.rows[0];

  return {
    days: result.rows.map((r) => ({
      day: r.day,
      users: Number(r.users),
      invitesRedeemed: Number(r.invites),
      now: Number(r.now),
      check: Number(r.check),
      refunds: Number(r.refunds),
      thumbsUp: Number(r.up),
      thumbsDown: Number(r.down),
      paywallViews: Number(r.paywall),
      purchases: {
        trip_pass: Number(r.trip_pass),
        check_pack: Number(r.check_pack),
        annual: Number(r.annual),
      },
      spendEur: Math.round(Number(r.spend) * 100_000) / 100_000,
    })),
    budget: row
      ? {
          month,
          spentEur: Number(row.spent),
          ceilingEur: Number(row.ceiling),
        }
      : null,
  };
}

const COLUMNS = [
  ["day", 10],
  ["users", 5],
  ["invites", 7],
  ["now", 5],
  ["check", 5],
  ["refunds", 7],
  ["up", 4],
  ["down", 4],
  ["paywall", 7],
  ["pass", 4],
  ["pack", 4],
  ["annual", 6],
  ["spend €", 8],
] as const;

function line(values: (string | number)[]): string {
  return values
    .map((value, i) => {
      const width = COLUMNS[i]![1];
      return i === 0
        ? String(value).padEnd(width)
        : String(value).padStart(width);
    })
    .join("  ");
}

function cells(d: Omit<DayStats, "day">): (string | number)[] {
  return [
    d.users,
    d.invitesRedeemed,
    d.now,
    d.check,
    d.refunds,
    d.thumbsUp,
    d.thumbsDown,
    d.paywallViews,
    d.purchases.trip_pass,
    d.purchases.check_pack,
    d.purchases.annual,
    d.spendEur.toFixed(2),
  ];
}

/** The table the CLI prints: one line per day, a total, then the month's budget. */
export function formatBetaStats(stats: BetaStats): string {
  const total = stats.days.reduce<Omit<DayStats, "day">>(
    (sum, d) => ({
      users: sum.users + d.users,
      invitesRedeemed: sum.invitesRedeemed + d.invitesRedeemed,
      now: sum.now + d.now,
      check: sum.check + d.check,
      refunds: sum.refunds + d.refunds,
      thumbsUp: sum.thumbsUp + d.thumbsUp,
      thumbsDown: sum.thumbsDown + d.thumbsDown,
      paywallViews: sum.paywallViews + d.paywallViews,
      purchases: {
        trip_pass: sum.purchases.trip_pass + d.purchases.trip_pass,
        check_pack: sum.purchases.check_pack + d.purchases.check_pack,
        annual: sum.purchases.annual + d.purchases.annual,
      },
      spendEur: sum.spendEur + d.spendEur,
    }),
    {
      users: 0,
      invitesRedeemed: 0,
      now: 0,
      check: 0,
      refunds: 0,
      thumbsUp: 0,
      thumbsDown: 0,
      paywallViews: 0,
      purchases: { trip_pass: 0, check_pack: 0, annual: 0 },
      spendEur: 0,
    },
  );
  const lines = [
    line(COLUMNS.map(([name]) => name)),
    ...stats.days.map((d) => line([d.day, ...cells(d)])),
    line(["total", ...cells(total)]),
    "",
    stats.budget
      ? `Spend this month: ${stats.budget.spentEur.toFixed(2)} EUR of ${stats.budget.ceilingEur.toFixed(2)} EUR (${stats.budget.month}, UTC)`
      : "Spend this month: no budget row yet.",
    "pass/pack/annual = paid test purchases; paywall = requests refused for no credit, another city or fair use.",
  ];
  return lines.join("\n");
}
