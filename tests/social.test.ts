import { describe, expect, it } from "vitest";
import { ordinal, rank, shownCode } from "@/lib/social";

const row = (name: string, counted: number, due: number, streak = 0, workouts = 0, me = false) => ({
  user_id: name,
  name,
  avatar: null,
  me,
  streak,
  days_counted: counted,
  days_due: due,
  workouts,
});

describe("a group's table", () => {
  it("ranks on the share of each person's own days, not the count", () => {
    // Two of two beats four of six: the newcomer has had fewer days to count.
    const table = rank([row("Old hand", 4, 6), row("Newcomer", 2, 2)]);
    expect(table.map((r) => [r.shown, r.pct, r.place])).toEqual([
      ["Newcomer", 100, 1],
      ["Old hand", 67, 2],
    ]);
  });

  it("breaks a level share on streak, then workouts", () => {
    const table = rank([row("A", 3, 4, 2, 1), row("B", 3, 4, 9, 0), row("C", 3, 4, 2, 3)]);
    expect(table.map((r) => r.shown)).toEqual(["B", "C", "A"]);
    expect(table.map((r) => r.place)).toEqual([1, 2, 3]);
  });

  it("gives people level on everything the same place", () => {
    const table = rank([row("A", 1, 2), row("B", 1, 2), row("C", 0, 2)]);
    expect(table.map((r) => r.place)).toEqual([1, 1, 3]);
  });

  it("leaves someone with nothing to count yet unplaced, at the bottom", () => {
    const table = rank([row("Monday morning", 0, 0, 30), row("B", 0, 3)]);
    expect(table.map((r) => [r.shown, r.pct, r.place])).toEqual([
      ["B", 0, 1],
      ["Monday morning", null, null],
    ]);
  });

  it("never shows more than 100%, and names the nameless", () => {
    const [only] = rank([{ ...row("", 5, 4), name: null }]);
    expect(only.pct).toBe(100);
    expect(only.shown).toBe("Someone");
  });
});

describe("small words", () => {
  it("counts places", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd"]);
  });
  it("splits a code in two", () => {
    expect(shownCode("ABCD2345")).toBe("ABCD-2345");
  });
});
