import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addDays,
  formatDayMonth,
  formatLong,
  formatShort,
  formatWeekdays,
  fromISO,
  toISO,
  todayISO,
  weekDates,
  weekStart,
  weekdayOf,
} from "@/lib/dates";

afterEach(() => {
  vi.useRealTimers();
});

describe("the test zone", () => {
  it("is Europe/London, so the daylight-saving cases below mean something", () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("Europe/London");
    expect(new Date(2026, 0, 15).getTimezoneOffset()).toBe(0);
    expect(new Date(2026, 6, 15).getTimezoneOffset()).toBe(-60);
  });
});

describe("toISO and fromISO", () => {
  it("formats the local calendar day, zero padded", () => {
    expect(toISO(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(toISO(new Date(2026, 11, 31, 23, 59, 59))).toBe("2026-12-31");
  });

  it("uses the local day, not the UTC one, just after midnight in summer", () => {
    // 00:30 British Summer Time on 30 June is 23:30 on 29 June in UTC.
    const d = new Date(2026, 5, 30, 0, 30);
    expect(d.toISOString().slice(0, 10)).toBe("2026-06-29");
    expect(toISO(d)).toBe("2026-06-30");
  });

  it("reads a date as local midnight", () => {
    const d = fromISO("2026-06-30");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 5, 30, 0]);
  });

  it("round trips", () => {
    for (const iso of ["2026-01-01", "2026-03-29", "2026-10-25", "2028-02-29", "2026-12-31"]) {
      expect(toISO(fromISO(iso))).toBe(iso);
    }
  });
});

describe("todayISO", () => {
  it("is the local day late in the evening", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 31, 23, 30));
    expect(todayISO()).toBe("2026-12-31");
  });

  it("is the local day after midnight in summer, when UTC is still on yesterday", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 30, 0, 30));
    expect(todayISO()).toBe("2026-06-30");
  });

  it("rolls over at midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59));
    expect(todayISO()).toBe("2026-12-31");
    vi.advanceTimersByTime(1000);
    expect(todayISO()).toBe("2027-01-01");
  });
});

describe("addDays", () => {
  it("moves forwards, backwards and not at all", () => {
    expect(addDays("2026-06-10", 1)).toBe("2026-06-11");
    expect(addDays("2026-06-10", -10)).toBe("2026-05-31");
    expect(addDays("2026-06-10", 0)).toBe("2026-06-10");
  });

  it("crosses a year boundary both ways", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2026-12-25", 14)).toBe("2027-01-08");
  });

  it("knows leap years", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("does not skip or repeat a day when the clocks go forward (29 March 2026)", () => {
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
    expect(addDays("2026-03-30", -1)).toBe("2026-03-29");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
  });

  it("does not skip or repeat a day when the clocks go back (25 October 2026)", () => {
    expect(addDays("2026-10-24", 1)).toBe("2026-10-25");
    expect(addDays("2026-10-25", 1)).toBe("2026-10-26");
    expect(addDays("2026-10-26", -1)).toBe("2026-10-25");
  });

  it("walks a whole year one day at a time without drifting", () => {
    let cursor = "2026-01-01";
    const seen = new Set<string>();
    for (let i = 0; i < 365; i++) {
      seen.add(cursor);
      cursor = addDays(cursor, 1);
    }
    expect(cursor).toBe("2027-01-01");
    expect(seen.size).toBe(365);
    expect(addDays("2026-01-01", 365)).toBe("2027-01-01");
  });
});

describe("weekdayOf", () => {
  it("counts from Sunday as 0", () => {
    expect(weekdayOf("2026-06-07")).toBe(0);
    expect(weekdayOf("2026-06-08")).toBe(1);
    expect(weekdayOf("2026-06-13")).toBe(6);
    expect(weekdayOf("2027-01-01")).toBe(5);
  });

  it("is right on the days the clocks change, both Sundays", () => {
    expect(weekdayOf("2026-03-29")).toBe(0);
    expect(weekdayOf("2026-10-25")).toBe(0);
  });
});

describe("weekStart and weekDates", () => {
  it("starts the week on Monday", () => {
    expect(weekStart("2026-06-08")).toBe("2026-06-08");
    expect(weekStart("2026-06-10")).toBe("2026-06-08");
    expect(weekStart("2026-06-14")).toBe("2026-06-08");
    expect(weekStart("2026-06-15")).toBe("2026-06-15");
  });

  it("lists Monday to Sunday", () => {
    expect(weekDates("2026-06-10")).toEqual([
      "2026-06-08",
      "2026-06-09",
      "2026-06-10",
      "2026-06-11",
      "2026-06-12",
      "2026-06-13",
      "2026-06-14",
    ]);
  });

  it("spans a year boundary", () => {
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
    expect(weekDates("2027-01-01")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });

  it("has seven different days in the weeks the clocks change", () => {
    expect(weekDates("2026-03-29")).toEqual([
      "2026-03-23",
      "2026-03-24",
      "2026-03-25",
      "2026-03-26",
      "2026-03-27",
      "2026-03-28",
      "2026-03-29",
    ]);
    expect(weekDates("2026-10-26")).toEqual([
      "2026-10-26",
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
      "2026-10-31",
      "2026-11-01",
    ]);
    expect(weekStart("2026-10-25")).toBe("2026-10-19");
  });
});

describe("display formats", () => {
  // Some ICU versions put a comma after the weekday in en-GB.
  it("formats dates in British order", () => {
    expect(formatLong("2027-01-01")).toMatch(/^Friday,? 1 January$/);
    expect(formatShort("2026-03-29")).toMatch(/^Sun,? 29 Mar$/);
    expect(formatDayMonth("2026-12-31")).toBe("31 Dec");
  });

  it("formatWeekdays lists days Monday first", () => {
    expect(formatWeekdays([])).toBe("Not scheduled");
    expect(formatWeekdays([0, 1, 2, 3, 4, 5, 6])).toBe("Every day");
    expect(formatWeekdays([0, 3, 1])).toBe("Mon · Wed · Sun");
    expect(formatWeekdays([5])).toBe("Fri");
  });
});
