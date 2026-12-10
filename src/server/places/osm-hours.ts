// A small parser for the common subset of the OpenStreetMap `opening_hours` syntax
// (https://wiki.openstreetmap.org/wiki/Key:opening_hours), no dependency (D41).
//
// Understood: `24/7`; rules separated by `;` or `,`; weekday lists and ranges
// (`Mo-Fr`, `Su, Tu-Th`, wrapping `Su-Mo`); several time ranges per rule
// (`12:00-15:00,19:00-23:00`); spaces around `-`; ranges past midnight
// (`18:00-02:00`, `17:00-25:00`); `off` / `closed`. A later rule for a day replaces
// an earlier one. `PH` (public holiday) selectors are ignored. Anything else (open
// ends `+`, quoted comments, months, `unknown`, `sunrise`) is not understood: the
// parser returns null and the caller drops the place rather than guess.

const MINUTES_PER_DAY = 24 * 60;
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;

/** Minutes from local midnight; `end` may run past midnight (up to 48:00). */
type TimeRange = { readonly start: number; readonly end: number };

export type OsmSchedule =
  | { readonly kind: "always" }
  /** `days[0]` is Monday. A day without ranges is closed. */
  | {
      readonly kind: "weekly";
      readonly days: readonly (readonly TimeRange[])[];
    };

const WEEKDAY_ITEM = /^(Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?/;
const TIME_RANGE = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})/;
const OFF = /^(off|closed)(?![A-Za-z])/;
const ALWAYS = "24/7";

function dayIndex(day: string): number {
  return WEEKDAYS.indexOf(day as (typeof WEEKDAYS)[number]);
}

function weekdaySpan(from: string, to: string | undefined): number[] {
  const start = dayIndex(from);
  if (to === undefined) return [start];
  const end = dayIndex(to);
  const span = [start];
  for (let day = start; day !== end;) {
    day = (day + 1) % 7;
    span.push(day);
  }
  return span;
}

function timeRange(match: RegExpExecArray): TimeRange | null {
  const [startH, startM, endH, endM] = match.slice(1, 5).map(Number) as [
    number,
    number,
    number,
    number,
  ];
  if (startM > 59 || endM > 59 || endH > 48) return null;
  const start = startH * 60 + startM;
  let end = endH * 60 + endM;
  if (start >= MINUTES_PER_DAY || end > 2 * MINUTES_PER_DAY) return null;
  if (end <= start) end += MINUTES_PER_DAY;
  if (end > 2 * MINUTES_PER_DAY) return null;
  return { start, end };
}

/** Parses one `;`-separated chunk into `days`. False = not understood. */
function parseChunk(text: string, days: TimeRange[][]): boolean {
  let pos = 0;
  for (;;) {
    let rest = text.slice(pos);
    if (rest.startsWith(ALWAYS)) {
      for (let day = 0; day < 7; day += 1) {
        days[day] = [{ start: 0, end: MINUTES_PER_DAY }];
      }
      pos += ALWAYS.length;
    } else {
      // Weekday selector (optional: without one the rule covers every day).
      let selected: number[] | null = null;
      for (;;) {
        const match = WEEKDAY_ITEM.exec(rest);
        if (!match) break;
        selected ??= [];
        if (match[1] === "PH") {
          if (match[2] !== undefined) return false;
        } else {
          selected.push(...weekdaySpan(match[1] as string, match[2]));
        }
        pos += match[0].length;
        rest = text.slice(pos);
        if (rest.startsWith(",") && WEEKDAY_ITEM.test(rest.slice(1))) {
          pos += 1;
          rest = text.slice(pos);
          continue;
        }
        break;
      }
      if (selected !== null) {
        // A selector must be followed by a space and a time spec.
        if (!rest.startsWith(" ")) return false;
        pos += 1;
        rest = text.slice(pos);
      }

      // Time spec: `off` / `closed`, or one or more time ranges.
      const ranges: TimeRange[] = [];
      const off = OFF.exec(rest);
      if (off) {
        pos += off[0].length;
      } else {
        for (;;) {
          const match = TIME_RANGE.exec(rest);
          const range = match ? timeRange(match) : null;
          if (!match || !range) return false;
          ranges.push(range);
          pos += match[0].length;
          rest = text.slice(pos);
          if (rest.startsWith(",") && /^\d/.test(rest.slice(1))) {
            pos += 1;
            rest = text.slice(pos);
            continue;
          }
          break;
        }
      }
      for (const day of selected ?? [0, 1, 2, 3, 4, 5, 6]) {
        days[day] = [...ranges];
      }
    }

    rest = text.slice(pos);
    if (rest === "") return true;
    // A comma that is not part of a weekday or time list starts a new rule.
    if (!rest.startsWith(",")) return false;
    pos += 1;
  }
}

/** Parses an `opening_hours` value; null = not understood (drop the place). */
export function parseOsmHours(value: string): OsmSchedule | null {
  const text = value
    .trim()
    .replace(/\s*-\s*/g, "-")
    .replace(/\s*,\s*/g, ",")
    .replace(/\s+/g, " ");
  if (text === "") return null;
  if (text === ALWAYS) return { kind: "always" };

  const days: TimeRange[][] = Array.from({ length: 7 }, () => []);
  for (const chunk of text.split(";")) {
    const rule = chunk.trim();
    if (rule === "") continue;
    if (!parseChunk(rule, days)) return null;
  }
  return { kind: "weekly", days };
}

// --- Time zone helpers (Intl only) -----------------------------------------------

type LocalParts = {
  year: number;
  month: number;
  day: number;
  /** 0 = Monday. */
  weekday: number;
  /** Minutes since local midnight (wall clock). */
  minutes: number;
  second: number;
};

/** Zones are few in practice; the cap only bounds odd spellings sent by callers. */
export const FORMATTER_CACHE_MAX = 64;
const formatters = new Map<string, Intl.DateTimeFormat>();

/** For tests: how many formatters are cached. */
export function formatterCacheSize(): number {
  return formatters.size;
}
const SHORT_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function formatter(timeZone: string): Intl.DateTimeFormat {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      weekday: "short",
    });
    if (formatters.size >= FORMATTER_CACHE_MAX) formatters.clear();
    formatters.set(timeZone, format);
  }
  return format;
}

function localParts(instant: number, timeZone: string): LocalParts {
  const parts: Record<string, string> = {};
  for (const part of formatter(timeZone).formatToParts(instant)) {
    parts[part.type] = part.value;
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: SHORT_WEEKDAYS.indexOf(parts.weekday ?? ""),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    second: Number(parts.second),
  };
}

/** The zone's UTC offset at an instant, in ms. */
function offsetMs(instant: number, timeZone: string): number {
  const local = localParts(instant, timeZone);
  const wallAsUtc =
    Date.UTC(local.year, local.month - 1, local.day) +
    local.minutes * 60_000 +
    local.second * 1000;
  return wallAsUtc - (instant - (((instant % 1000) + 1000) % 1000));
}

/** The instant of a wall-clock time (`minutes` after local midnight of a date). */
function wallToInstant(
  date: Pick<LocalParts, "year" | "month" | "day">,
  minutes: number,
  timeZone: string,
): number {
  const wallAsUtc =
    Date.UTC(date.year, date.month - 1, date.day) + minutes * 60_000;
  const firstOffset = offsetMs(wallAsUtc, timeZone);
  let instant = wallAsUtc - firstOffset;
  const secondOffset = offsetMs(instant, timeZone);
  if (secondOffset !== firstOffset) instant = wallAsUtc - secondOffset;
  return instant;
}

/**
 * Minutes until the place closes, read on the wall clock of `timeZone` (DST-aware).
 * `"closed"` = not open now. `null` = open around the clock: `24/7`, or open without
 * a break for the whole look-ahead window (today and the next two days).
 */
export function minutesUntilClose(
  schedule: OsmSchedule,
  now: Date,
  timeZone: string,
): number | null | "closed" {
  if (schedule.kind === "always") return null;
  const local = localParts(now.getTime(), timeZone);

  // Ranges from yesterday (they may run past midnight) to the day after tomorrow,
  // in minutes relative to today's local midnight, merged where they touch.
  const ranges: { start: number; end: number }[] = [];
  for (let offset = -1; offset <= 2; offset += 1) {
    const day = (local.weekday + offset + 7) % 7;
    for (const range of schedule.days[day] ?? []) {
      ranges.push({
        start: range.start + offset * MINUTES_PER_DAY,
        end: range.end + offset * MINUTES_PER_DAY,
      });
    }
  }
  ranges.sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }

  const open = merged.find(
    (range) => range.start <= local.minutes && local.minutes < range.end,
  );
  if (!open) return "closed";
  if (open.end >= 3 * MINUTES_PER_DAY) return null;

  const closesAt = wallToInstant(local, open.end, timeZone);
  return Math.floor((closesAt - now.getTime()) / 60_000);
}
