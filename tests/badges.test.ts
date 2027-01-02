import { describe, expect, it } from "vitest";
import { badgesFor, earlyWorkouts, longestStreak, nextStreakBadge, NO_TALLY } from "@/lib/badges";
import { newlyEarned } from "@/lib/newBadges";
import { changeOver } from "@/lib/weight";

const day = (date: string, complete = true, freeze_used = false) => ({ date, complete, freeze_used });

describe("longestStreak", () => {
  it("is zero with no days", () => {
    expect(longestStreak([])).toBe(0);
  });

  it("finds the longest run, not the latest", () => {
    const days = [day("2026-03-01"), day("2026-03-02"), day("2026-03-03"), day("2026-03-05"), day("2026-03-06")];
    expect(longestStreak(days)).toBe(3);
  });

  it("lets a frozen day hold a run together without counting it", () => {
    const days = [day("2026-03-01"), day("2026-03-02", false, true), day("2026-03-03")];
    expect(longestStreak(days)).toBe(2);
  });

  it("ignores days that neither counted nor were frozen", () => {
    const days = [day("2026-03-01"), day("2026-03-02", false), day("2026-03-03")];
    expect(longestStreak(days)).toBe(1);
  });

  it("does not depend on the order given", () => {
    expect(longestStreak([day("2026-03-03"), day("2026-03-01"), day("2026-03-02")])).toBe(3);
  });
});

describe("badgesFor", () => {
  it("earns nothing from nothing", () => {
    expect(badgesFor(NO_TALLY).filter((b) => b.earned)).toEqual([]);
  });

  it("earns a badge exactly at its number", () => {
    const earned = badgesFor({ ...NO_TALLY, streak: 7, workouts: 1, meals: 4 })
      .filter((b) => b.earned)
      .map((b) => b.id);
    expect(earned).toEqual(["streak-3", "streak-7", "workout-1"]);
  });

  it("earns every lower badge of a kind", () => {
    const earned = badgesFor({ ...NO_TALLY, streak: 40 }).filter((b) => b.earned);
    expect(earned.map((b) => b.at)).toEqual([3, 7, 14, 30]);
  });
});

describe("the new badges", () => {
  it("counts tonnes, not kilograms", () => {
    const ids = (tonnes: number) => badgesFor({ ...NO_TALLY, tonnes }).filter((b) => b.earned).map((b) => b.id);
    expect(ids(9.99)).toEqual([]);
    expect(ids(10)).toEqual(["lifted-10t"]);
    expect(ids(120)).toEqual(["lifted-10t", "lifted-100t"]);
  });

  it("earns the once-only badges from a single time", () => {
    const earned = badgesFor({ ...NO_TALLY, scans: 1, goalReached: 1, groups: 1, coachAsks: 3, earlyWorkouts: 1 });
    expect(earned.filter((b) => b.earned).map((b) => b.id)).toEqual(["scan-1", "weight-goal", "group-join", "coach-1", "early-bird"]);
  });

  it("has a picture for every badge", async () => {
    const { existsSync } = await import("node:fs");
    const missing = badgesFor(NO_TALLY).filter((b) => !existsSync(`public/badges/${b.id}.png`));
    expect(missing.map((b) => b.id)).toEqual([]);
  });

  it("counts a workout as early from 4 until 8 in the morning", () => {
    const at = (hour: number) => new Date(2026, 2, 10, hour, 30).toISOString();
    expect(earlyWorkouts([at(3), at(4), at(7), at(8), at(19), null])).toBe(2);
  });
});

describe("nextStreakBadge", () => {
  it("is the first one above the streak", () => {
    expect(nextStreakBadge(0)).toBe(3);
    expect(nextStreakBadge(3)).toBe(7);
    expect(nextStreakBadge(7)).toBe(14);
    expect(nextStreakBadge(99)).toBe(100);
  });

  it("is null once all are earned", () => {
    expect(nextStreakBadge(365)).toBeNull();
  });
});

describe("changeOver", () => {
  const w = (date: string, weight_kg: number) => ({ id: date, date, weight_kg });
  const weighIns = [w("2026-01-01", 80), w("2026-02-20", 81), w("2026-03-08", 81.5), w("2026-03-10", 82)];

  it("compares with the last weigh-in on or before that many days ago", () => {
    expect(changeOver(weighIns, 7, "2026-03-10")).toBe(1);
    expect(changeOver(weighIns, 1, "2026-03-10")).toBe(0.5);
  });

  it("uses the first weigh-in for all time", () => {
    expect(changeOver(weighIns, null, "2026-03-10")).toBe(2);
  });

  it("is null with nothing that far back", () => {
    expect(changeOver(weighIns, 90, "2026-03-10")).toBeNull();
    expect(changeOver([w("2026-03-10", 82)], null, "2026-03-10")).toBeNull();
    expect(changeOver([], 7, "2026-03-10")).toBeNull();
  });
});

describe("newlyEarned", () => {
  const badges = badgesFor({ ...NO_TALLY, streak: 7, workouts: 1 });

  it("celebrates nothing the first time a phone looks", () => {
    expect(newlyEarned(badges, null)).toEqual([]);
  });

  it("gives the earned badges not yet celebrated, in order", () => {
    expect(newlyEarned(badges, ["streak-3"]).map((b) => b.id)).toEqual(["streak-7", "workout-1"]);
  });

  it("gives nothing once all are celebrated, and never one not earned", () => {
    expect(newlyEarned(badges, ["streak-3", "streak-7", "workout-1"])).toEqual([]);
    expect(newlyEarned(badges, []).some((b) => !b.earned)).toBe(false);
  });
});
