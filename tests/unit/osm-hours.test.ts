import { describe, expect, it } from "vitest";
import {
  FORMATTER_CACHE_MAX,
  formatterCacheSize,
  minutesUntilClose,
  parseOsmHours,
  type OsmSchedule,
} from "@/server/places/osm-hours";

const LISBON = "Europe/Lisbon";

function parsed(value: string): OsmSchedule {
  const schedule = parseOsmHours(value);
  if (!schedule) throw new Error(`did not parse: ${value}`);
  return schedule;
}

function until(value: string, iso: string, timeZone = LISBON) {
  return minutesUntilClose(parsed(value), new Date(iso), timeZone);
}

// December: Lisbon is on UTC+0. 2026-12-09 is a Wednesday.
describe("minutesUntilClose", () => {
  it("counts the minutes to closing time today", () => {
    expect(until("Mo-Su 08:00-23:00", "2026-12-09T22:00:00Z")).toBe(60);
  });

  it("uses the previous day's range past midnight", () => {
    expect(until("Mo-Su 18:00-02:00", "2026-12-10T01:00:00Z")).toBe(60);
  });

  it("is closed on a day the schedule does not cover", () => {
    // 2026-12-12 is a Saturday.
    expect(until("Mo-Fr 09:00-17:00", "2026-12-12T12:00:00Z")).toBe("closed");
  });

  it("is closed before opening time and after closing time", () => {
    expect(until("Mo-Su 08:00-23:00", "2026-12-09T07:59:00Z")).toBe("closed");
    expect(until("Mo-Su 08:00-23:00", "2026-12-09T23:00:00Z")).toBe("closed");
  });

  it("returns null for a place open around the clock", () => {
    expect(until("24/7", "2026-12-09T12:00:00Z")).toBeNull();
    expect(until("Mo-Su 00:00-24:00", "2026-12-09T12:00:00Z")).toBeNull();
  });

  it("reads the wall clock in the given time zone", () => {
    // 21:00Z is 22:00 in Rome (UTC+1 in December).
    expect(
      until("Mo-Su 08:00-23:00", "2026-12-09T21:00:00Z", "Europe/Rome"),
    ).toBe(60);
  });

  it("handles the spring DST change (Lisbon, 2027-03-28)", () => {
    // 00:30 WET; at 01:00Z the clock jumps to 02:00 WEST, so 02:00 is 30 min away.
    expect(until("Mo-Su 18:00-02:00", "2027-03-28T00:30:00Z")).toBe(30);
    // 20:00Z is 21:00 WEST: 23:00 is two hours away.
    expect(until("Mo-Su 08:00-23:00", "2027-03-28T20:00:00Z")).toBe(120);
  });

  it("handles the autumn DST change (Lisbon, 2027-10-31)", () => {
    // 23:30Z is 00:30 WEST; 01:00-02:00 repeats, and 02:00 WET is 02:00Z.
    expect(until("Mo-Su 18:00-02:00", "2027-10-30T23:30:00Z")).toBe(150);
  });

  it("joins a range ending at midnight with one starting at midnight", () => {
    expect(
      until("Mo-Fr 08:00-24:00; Sa 00:00-03:00", "2026-12-11T23:00:00Z"),
    ).toBe(240);
  });
});

describe("parseOsmHours", () => {
  it("parses spaces around the dash and several rules", () => {
    const value = "Mo-Fr 15:00 - 23:00; Sa-Su 13:00 - 23:00";
    expect(parseOsmHours(value)).not.toBeNull();
    // Saturday 14:00.
    expect(until(value, "2026-12-12T14:00:00Z")).toBe(540);
    // Wednesday 14:00: not open yet.
    expect(until(value, "2026-12-09T14:00:00Z")).toBe("closed");
  });

  it("returns null for an open end or a quoted comment", () => {
    expect(parseOsmHours("Mo-Su 17:30+")).toBeNull();
    expect(parseOsmHours('Tu-Fr "on request"')).toBeNull();
    expect(parseOsmHours("Mo-Fr 10:00-12:00+")).toBeNull();
  });

  it("returns null for months, unknown, sunrise and empty values", () => {
    expect(parseOsmHours("Jan-Mar Mo-Fr 09:00-17:00")).toBeNull();
    expect(parseOsmHours("unknown")).toBeNull();
    expect(parseOsmHours("sunrise-sunset")).toBeNull();
    expect(parseOsmHours("")).toBeNull();
    expect(parseOsmHours("Mo-Fr")).toBeNull();
    expect(parseOsmHours("Mo-Fr 25:00-26:00")).toBeNull();
  });

  it("lets a later rule replace an earlier one for the same day", () => {
    const value = "Mo-Su 09:00-17:00; We off";
    expect(until(value, "2026-12-09T12:00:00Z")).toBe("closed");
    expect(until(value, "2026-12-10T12:00:00Z")).toBe(300);
    expect(until("Mo-Su 09:00-17:00; We closed", "2026-12-09T12:00:00Z")).toBe(
      "closed",
    );
  });

  it("parses weekday lists and wrapping ranges", () => {
    const list = "Su, Tu-Th 10:00-12:00";
    expect(until(list, "2026-12-13T11:00:00Z")).toBe(60); // Sunday
    expect(until(list, "2026-12-14T11:00:00Z")).toBe("closed"); // Monday
    const wrap = "Su-Mo 10:00-12:00";
    expect(until(wrap, "2026-12-14T11:00:00Z")).toBe(60); // Monday
    expect(until(wrap, "2026-12-15T11:00:00Z")).toBe("closed"); // Tuesday
  });

  it("parses several time ranges on one day", () => {
    const value = "Mo-Su 12:00-15:00,19:00-23:00";
    expect(until(value, "2026-12-09T14:00:00Z")).toBe(60);
    expect(until(value, "2026-12-09T16:00:00Z")).toBe("closed");
    expect(
      until("Mo-Su 12:00-15:00, 19:00-23:00", "2026-12-09T20:00:00Z"),
    ).toBe(180);
  });

  it("parses hours past 24:00", () => {
    expect(until("Mo-Su 17:00-25:00", "2026-12-10T00:30:00Z")).toBe(30);
  });

  it("treats a comma before a weekday as a rule separator", () => {
    const value = "Mo-Fr 09:00-17:00, Sa 10:00-14:00";
    expect(until(value, "2026-12-12T13:00:00Z")).toBe(60);
    expect(until(value, "2026-12-13T13:00:00Z")).toBe("closed");
  });

  it("applies times without a weekday to every day", () => {
    expect(until("10:00-20:00", "2026-12-13T19:00:00Z")).toBe(60);
  });

  it("ignores PH rules", () => {
    const value = "Mo-Su 09:00-17:00; PH off";
    expect(until(value, "2026-12-09T16:00:00Z")).toBe(60);
    expect(until("Mo-Fr,PH 09:00-17:00", "2026-12-09T16:00:00Z")).toBe(60);
    expect(until("24/7; PH off", "2026-12-09T16:00:00Z")).toBeNull();
  });
});

describe("time zone formatter cache", () => {
  it("stays bounded when callers spell zones many ways", () => {
    const base = "europe/rome";
    const letters = [...base].map((c, i) => [i, c] as const);
    const schedule = parsed("Mo-Su 08:00-23:00");
    for (let mask = 0; mask < 200; mask += 1) {
      const zone = letters
        .map(([i, c]) => ((mask >> i) & 1 ? c.toUpperCase() : c))
        .join("");
      minutesUntilClose(schedule, new Date("2026-12-09T12:00:00Z"), zone);
    }
    expect(formatterCacheSize()).toBeLessThanOrEqual(FORMATTER_CACHE_MAX);
  });
});
