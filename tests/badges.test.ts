import { describe, expect, it } from "vitest";
import { badgesFor, longestStreak, nextStreakBadge } from "@/lib/badges";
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
    expect(badgesFor({ streak: 0, workouts: 0, bests: 0, meals: 0 }).filter((b) => b.earned)).toEqual([]);
  });

  it("earns a badge exactly at its number", () => {
    const earned = badgesFor({ streak: 7, workouts: 1, bests: 0, meals: 4 })
      .filter((b) => b.earned)
      .map((b) => b.id);
    expect(earned).toEqual(["streak-7", "workout-1"]);
  });

  it("earns every lower badge of a kind", () => {
    const earned = badgesFor({ streak: 40, workouts: 0, bests: 0, meals: 0 }).filter((b) => b.earned);
    expect(earned.map((b) => b.at)).toEqual([7, 14, 30]);
  });
});

describe("nextStreakBadge", () => {
  it("is the first one above the streak", () => {
    expect(nextStreakBadge(0)).toBe(7);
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
