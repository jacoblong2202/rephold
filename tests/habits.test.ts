import { describe, expect, it } from "vitest";
import {
  amountOn,
  bestStreak,
  dueOn,
  formatAmount,
  habitStreak,
  historyFloor,
  historyGrid,
  isCounted,
  logDone,
  monthCount,
  scheduledOn,
  tickedByHabit,
  tickedDates,
  weekCells,
  weekSummary,
} from "@/lib/habits";
import { habit, habitLog } from "./fixtures";

// June 2026 starts on a Monday.
const FLOOR = "2026-01-05";
const mwf = habit("gym", { weekdays: [1, 3, 5], start_date: "2026-06-01" });
const daily = habit("read", { start_date: "2026-06-01" });
const ticks = (...dates: string[]) => new Set(dates);

describe("scheduledOn and dueOn", () => {
  it("needs one of the habit's weekdays, on or after its start", () => {
    expect(scheduledOn(mwf, "2026-06-01")).toBe(true);
    expect(scheduledOn(mwf, "2026-06-02")).toBe(false);
    expect(scheduledOn(mwf, "2026-05-29")).toBe(false);
  });

  it("a paused habit is still scheduled, but not due", () => {
    const paused = { ...mwf, active: false };
    expect(scheduledOn(paused, "2026-06-01")).toBe(true);
    expect(dueOn(paused, "2026-06-01")).toBe(false);
    expect(dueOn(mwf, "2026-06-01")).toBe(true);
  });
});

describe("logDone, amountOn and ticked days", () => {
  const water = habit("water", { target: 2000 });

  it("a plain habit is done by any log", () => {
    expect(logDone(daily, { amount: null })).toBe(true);
    expect(isCounted(daily)).toBe(false);
  });

  it("a counted habit needs its target, or an old tick with no amount", () => {
    expect(isCounted(water)).toBe(true);
    expect(logDone(water, { amount: 1999 })).toBe(false);
    expect(logDone(water, { amount: 2000 })).toBe(true);
    expect(logDone(water, { amount: null })).toBe(true);
    expect(logDone(water, { amount: 0 })).toBe(false);
  });

  it("amountOn reads the day's amount, the target for an old tick, nought with no log", () => {
    const logs = [habitLog("water", "2026-06-01", 750), habitLog("water", "2026-06-02", null), habitLog("read", "2026-06-03", 5)];
    expect(amountOn(water, logs, "2026-06-01")).toBe(750);
    expect(amountOn(water, logs, "2026-06-02")).toBe(2000);
    expect(amountOn(water, logs, "2026-06-03")).toBe(0);
  });

  it("tickedDates and tickedByHabit leave out part-done counted days and unknown habits", () => {
    const logs = [
      habitLog("water", "2026-06-01", 750),
      habitLog("water", "2026-06-02", 2000),
      habitLog("read", "2026-06-01"),
      habitLog("gone", "2026-06-01"),
    ];
    expect([...tickedDates(water, logs)]).toEqual(["2026-06-02"]);
    const all = tickedByHabit([water, daily], logs);
    expect([...all.keys()].sort()).toEqual(["read", "water"]);
    expect([...all.get("water")!]).toEqual(["2026-06-02"]);
    expect([...all.get("read")!]).toEqual(["2026-06-01"]);
  });

  it("formatAmount separates thousands", () => {
    expect(formatAmount(10000)).toBe("10,000");
    expect(formatAmount(250)).toBe("250");
  });
});

describe("historyFloor", () => {
  it("is the Monday 26 weeks of history back, counting this week", () => {
    expect(historyFloor("2026-06-03")).toBe("2025-12-08");
    expect(historyFloor("2026-06-01")).toBe("2025-12-08");
    expect(historyFloor("2026-06-07")).toBe("2025-12-08");
  });
});

describe("weekCells and historyGrid", () => {
  it("marks this week's days done, open, off or ahead", () => {
    const cells = weekCells(mwf, ticks("2026-06-01"), "2026-06-03");
    expect(cells.map((c) => c.state)).toEqual(["done", "off", "open", "off", "ahead", "off", "off"]);
    expect(cells.map((c) => c.today)).toEqual([false, false, true, false, false, false, false]);
    expect(cells[0].date).toBe("2026-06-01");
  });

  it("shows a tick on a day that isn't the habit's as done", () => {
    expect(weekCells(mwf, ticks("2026-06-02"), "2026-06-03")[1].state).toBe("done");
  });

  it("shows days before the habit was added as off", () => {
    const cells = weekCells({ ...daily, start_date: "2026-06-03" }, ticks(), "2026-06-04");
    expect(cells.map((c) => c.state)).toEqual(["off", "off", "open", "open", "ahead", "ahead", "ahead"]);
  });

  it("lays out the last weeks as Monday-to-Sunday columns ending with this week", () => {
    const grid = historyGrid(daily, ticks("2026-06-01"), "2026-06-03", 3);
    expect(grid).toHaveLength(3);
    expect(grid.map((week) => week[0].date)).toEqual(["2026-05-18", "2026-05-25", "2026-06-01"]);
    expect(grid[2].map((c) => c.state)).toEqual(["done", "open", "open", "ahead", "ahead", "ahead", "ahead"]);
    expect(grid[0].every((c) => c.state === "off")).toBe(true);
    expect(new Set(grid.flat().map((c) => c.date)).size).toBe(21);
  });
});

describe("habitStreak", () => {
  it("is nought with no ticks", () => {
    expect(habitStreak(daily, ticks(), "2026-06-06", FLOOR)).toEqual({ days: 0, more: false });
  });

  it("counts the run ending today", () => {
    expect(habitStreak(daily, ticks("2026-06-04", "2026-06-05", "2026-06-06"), "2026-06-06", FLOOR)).toEqual({ days: 3, more: false });
  });

  it("counts the run ending yesterday while today is still open", () => {
    expect(habitStreak(daily, ticks("2026-06-04", "2026-06-05"), "2026-06-06", FLOOR)).toEqual({ days: 2, more: false });
  });

  it("is broken by an open day", () => {
    expect(habitStreak(daily, ticks("2026-06-01", "2026-06-02", "2026-06-04", "2026-06-05"), "2026-06-06", FLOOR).days).toBe(2);
    expect(habitStreak(daily, ticks("2026-06-01", "2026-06-02"), "2026-06-06", FLOOR).days).toBe(0);
  });

  it("skips days that aren't the habit's rather than breaking", () => {
    expect(habitStreak(mwf, ticks("2026-06-01", "2026-06-03", "2026-06-05"), "2026-06-06", FLOOR)).toEqual({ days: 3, more: false });
    // Sunday: Friday's tick still stands, with Saturday and Sunday off.
    expect(habitStreak(mwf, ticks("2026-06-01", "2026-06-03", "2026-06-05"), "2026-06-07", FLOOR).days).toBe(3);
  });

  it("is broken by a missed day of the habit's", () => {
    expect(habitStreak(mwf, ticks("2026-06-01", "2026-06-05"), "2026-06-06", FLOOR).days).toBe(1);
  });

  it("counts an extra tick on an off day", () => {
    expect(habitStreak(mwf, ticks("2026-06-03", "2026-06-04", "2026-06-05"), "2026-06-05", FLOOR).days).toBe(3);
  });

  it("stops at the day the habit was added, without asking for more", () => {
    const all = ticks("2026-05-30", "2026-05-31", "2026-06-01", "2026-06-02");
    expect(habitStreak(daily, all, "2026-06-02", FLOOR)).toEqual({ days: 2, more: false });
  });

  it("says there may be more when the run reaches the edge of loaded history", () => {
    const old = habit("old", { start_date: "2025-01-01" });
    const all = ticks("2026-06-03", "2026-06-04", "2026-06-05");
    expect(habitStreak(old, all, "2026-06-05", "2026-06-03")).toEqual({ days: 3, more: true });
    expect(habitStreak(old, all, "2026-06-05", "2026-06-02")).toEqual({ days: 3, more: false });
  });

  it("runs across the year boundary and a clock change", () => {
    const old = habit("old", { start_date: "2025-01-01" });
    expect(habitStreak(old, ticks("2026-12-30", "2026-12-31", "2027-01-01"), "2027-01-01", "2026-07-06").days).toBe(3);
    expect(habitStreak(old, ticks("2026-03-28", "2026-03-29", "2026-03-30"), "2026-03-30", FLOOR).days).toBe(3);
  });
});

describe("bestStreak", () => {
  it("finds the longest run, not the latest", () => {
    const all = ticks("2026-06-01", "2026-06-02", "2026-06-03", "2026-06-05", "2026-06-06");
    expect(bestStreak(daily, all, "2026-06-06", FLOOR)).toBe(3);
  });

  it("skips off days and resets on a missed one", () => {
    expect(bestStreak(mwf, ticks("2026-06-01", "2026-06-03", "2026-06-08"), "2026-06-08", FLOOR)).toBe(2);
  });

  it("does not let an open today end the run", () => {
    expect(bestStreak(daily, ticks("2026-06-04", "2026-06-05"), "2026-06-06", FLOOR)).toBe(2);
  });

  it("only looks at loaded history", () => {
    const old = habit("old", { start_date: "2025-01-01" });
    const all = ticks("2026-05-30", "2026-05-31", "2026-06-01", "2026-06-02");
    expect(bestStreak(old, all, "2026-06-02", "2026-06-01")).toBe(2);
  });

  it("is nought with no ticks", () => {
    expect(bestStreak(daily, ticks(), "2026-06-06", FLOOR)).toBe(0);
  });
});

describe("monthCount", () => {
  it("counts the habit's days this month up to today", () => {
    expect(monthCount(mwf, ticks("2026-06-01", "2026-06-03"), "2026-06-06")).toEqual({ done: 2, due: 3 });
  });

  it("counts a tick on an off day as both due and done", () => {
    expect(monthCount(mwf, ticks("2026-06-01", "2026-06-02", "2026-06-03"), "2026-06-06")).toEqual({ done: 3, due: 4 });
  });

  it("starts again on the first, leaving last month out", () => {
    const old = habit("old", { start_date: "2025-01-01" });
    expect(monthCount(old, ticks("2026-12-31", "2027-01-01"), "2027-01-01")).toEqual({ done: 1, due: 1 });
  });
});

describe("weekSummary", () => {
  it("adds up ticks made out of ticks due so far, leaving out paused habits", () => {
    const paused = habit("paused", { active: false, start_date: "2026-06-01" });
    const ticked = new Map([
      ["gym", ticks("2026-06-01")],
      ["read", ticks("2026-06-01", "2026-06-02", "2026-06-05")],
      ["paused", ticks("2026-06-01")],
    ]);
    const week = weekSummary([mwf, daily, paused], ticked, "2026-06-03");
    // Mon: gym + read, both done. Tue: read, done. Wed: gym + read, neither yet.
    expect(week.done).toBe(3);
    expect(week.due).toBe(5);
    expect(week.days.map((d) => [d.due, d.done])).toEqual([
      [2, 2],
      [1, 1],
      [2, 0],
      [1, 0],
      [2, 1],
      [1, 0],
      [1, 0],
    ]);
    expect(week.days.map((d) => d.ahead)).toEqual([false, false, false, true, true, true, true]);
    expect(week.days[2].today).toBe(true);
  });
});
