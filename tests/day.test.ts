import { describe, expect, it } from "vitest";
import { computeDay, computeStreak, dayPercent, freezeOffer, freezesLeft, streakEndingAt } from "@/lib/day";
import { dayInput, meal, move, session, status, workout } from "./fixtures";

// Wednesday 10 June 2026.
const DAY = "2026-06-10";
const WEDNESDAY = 3;

describe("dayPercent", () => {
  it("rounds down, but shows a true 80% as 80", () => {
    expect(dayPercent(0.8)).toBe(80);
    expect(dayPercent(0.799)).toBe(79);
    expect(dayPercent(2.5 / 3)).toBe(83);
    expect(dayPercent(0.29)).toBe(29);
    expect(dayPercent(1)).toBe(100);
    expect(dayPercent(0)).toBe(0);
  });
});

describe("computeDay", () => {
  it("a run on the day counts it, and a run on another day does not", () => {
    const ran = computeDay({ ...dayInput(), runs: [{ date: DAY }] }, DAY);
    expect(ran).toMatchObject({ ran: true, complete: true, trained: false, full: false });
    const other = computeDay({ ...dayInput(), runs: [{ date: "2026-06-09" }] }, DAY);
    expect(other).toMatchObject({ ran: false, complete: false });
  });

  it("an empty rest day has nothing done and does not count", () => {
    const day = computeDay(dayInput(), DAY);
    expect(day).toMatchObject({
      date: DAY,
      restDay: true,
      trained: false,
      session: null,
      proteinTotal: 0,
      proteinTarget: 100,
      proteinHit: false,
      progress: 0,
      complete: false,
      full: false,
    });
    expect(day.scheduled).toEqual([]);
  });

  it("a rest day is all about food", () => {
    const day = computeDay(dayInput({ proteinLogs: [meal(DAY, 60), meal(DAY, 40), meal("2026-06-09", 500)] }), DAY);
    expect(day.proteinTotal).toBe(100);
    expect(day).toMatchObject({ proteinHit: true, progress: 1, complete: true, full: true });
  });

  it("counts with any food logged, however little", () => {
    const little = computeDay(dayInput({ proteinLogs: [meal(DAY, 5)] }), DAY);
    expect(little.progress).toBeCloseTo(0.05, 10);
    expect(little).toMatchObject({ complete: true, full: false });
    const other = computeDay(dayInput({ proteinLogs: [meal("2026-06-09", 100)] }), DAY);
    expect(other.complete).toBe(false);
  });

  it("counts with a finished workout and no food, on a planned day or a rest day", () => {
    const planned = computeDay(dayInput({ workouts: [workout("push", [WEDNESDAY])], sessions: [session(DAY, true)] }), DAY);
    expect(planned).toMatchObject({ trained: true, complete: true, full: false, progress: 0.5 });
    const rest = computeDay(dayInput({ sessions: [session(DAY, true)] }), DAY);
    expect(rest).toMatchObject({ restDay: true, complete: true, progress: 0 });
  });

  it("adds up calories, carbs and fat from meals that have them", () => {
    const day = computeDay(
      dayInput({ proteinLogs: [meal(DAY, 30, { calories: 500, carbs_g: 40, fat_g: 20 }), meal(DAY, 20), meal(DAY, 10, { calories: 250 })] }),
      DAY,
    );
    expect(day).toMatchObject({ proteinTotal: 60, calories: 750, carbs: 40, fat: 20 });
  });

  it("a training day averages training and food", () => {
    const input = dayInput({ workouts: [workout("push", [WEDNESDAY])], proteinLogs: [meal(DAY, 50)] });
    const untrained = computeDay(input, DAY);
    expect(untrained.restDay).toBe(false);
    expect(untrained.scheduled.map((w) => w.id)).toEqual(["push"]);
    expect(untrained).toMatchObject({ trained: false, progress: 0.25, complete: true });

    const trained = computeDay({ ...input, sessions: [session(DAY, true)] }, DAY);
    expect(trained).toMatchObject({ trained: true, progress: 0.75, complete: true, full: false });
  });

  it("a started but unfinished session is not trained, though it is the day's session", () => {
    const day = computeDay(dayInput({ workouts: [workout("push", [WEDNESDAY])], sessions: [session(DAY, false)] }), DAY);
    expect(day.trained).toBe(false);
    expect(day.session?.id).toBe(`session-${DAY}`);
    expect(day.progress).toBe(0);
    expect(day.complete).toBe(false);
  });

  it("prefers the finished session when the day has two", () => {
    const day = computeDay(dayInput({ sessions: [session(DAY, false, "open"), session(DAY, true, "done")] }), DAY);
    expect(day.session?.id).toBe("done");
    expect(day.trained).toBe(true);
  });

  it("training on a rest day adds nothing to the share, which stays about food", () => {
    const day = computeDay(dayInput({ sessions: [session(DAY, true)], proteinLogs: [meal(DAY, 50)] }), DAY);
    expect(day).toMatchObject({ restDay: true, trained: true, progress: 0.5, complete: true });
  });

  it("a workout moved away leaves a rest day, and one moved here makes a training day", () => {
    const workouts = [workout("push", [WEDNESDAY])];
    const away = computeDay(dayInput({ workouts, moves: [move("push", DAY, "2026-06-11")] }), DAY);
    expect(away.restDay).toBe(true);
    const arrived = computeDay(dayInput({ workouts, moves: [move("push", DAY, "2026-06-11")] }), "2026-06-11");
    expect(arrived.scheduled.map((w) => w.id)).toEqual(["push"]);
    const skipped = computeDay(dayInput({ workouts, moves: [move("push", DAY, null)] }), DAY);
    expect(skipped.restDay).toBe(true);
  });

  it("is full with the planned workout done and protein reached", () => {
    const day = computeDay(
      dayInput({ workouts: [workout("push", [WEDNESDAY])], sessions: [session(DAY, true)], proteinLogs: [meal(DAY, 100)] }),
      DAY,
    );
    expect(day).toMatchObject({ full: true, complete: true, progress: 1 });
  });

  it("does not divide by a zero protein target", () => {
    const day = computeDay(dayInput({ profile: { protein_target_g: 0 } }), DAY);
    expect(day).toMatchObject({ proteinHit: true, progress: 1, full: true });
  });
});

describe("computeStreak", () => {
  it("is nought with no days", () => {
    expect(computeStreak([], DAY)).toBe(0);
  });

  it("counts the run ending yesterday while today is still open", () => {
    const days = [status("2026-06-07"), status("2026-06-08"), status("2026-06-09")];
    expect(computeStreak(days, DAY)).toBe(3);
  });

  it("adds today once it counts", () => {
    const days = [status("2026-06-08"), status("2026-06-09"), status(DAY)];
    expect(computeStreak(days, DAY)).toBe(3);
  });

  it("stops at a missed day", () => {
    const days = [status("2026-06-06"), status("2026-06-07"), status("2026-06-08", "missed"), status("2026-06-09")];
    expect(computeStreak(days, DAY)).toBe(1);
    expect(computeStreak([status("2026-06-05"), status("2026-06-06")], DAY)).toBe(0);
  });

  it("is broken by missing yesterday, whatever came before", () => {
    expect(computeStreak([status("2026-06-07"), status("2026-06-08")], DAY)).toBe(0);
  });

  it("lets a frozen day bridge the run without adding to it", () => {
    const days = [status("2026-06-06"), status("2026-06-07"), status("2026-06-08", "frozen"), status("2026-06-09")];
    expect(computeStreak(days, DAY)).toBe(3);
    expect(computeStreak([status("2026-06-08"), status("2026-06-09", "frozen")], DAY)).toBe(1);
  });

  it("does not depend on the order of the rows", () => {
    const days = [status("2026-06-09"), status("2026-06-07"), status("2026-06-08")];
    expect(computeStreak(days, DAY)).toBe(3);
  });

  it("runs across a year boundary and both clock changes", () => {
    expect(computeStreak([status("2026-12-30"), status("2026-12-31"), status("2027-01-01")], "2027-01-02")).toBe(3);
    expect(computeStreak([status("2026-03-28"), status("2026-03-29"), status("2026-03-30")], "2026-03-31")).toBe(3);
    expect(computeStreak([status("2026-10-24"), status("2026-10-25"), status("2026-10-26")], "2026-10-26")).toBe(3);
  });

  it("streakEndingAt counts the run ending exactly on a day", () => {
    const days = [status("2026-06-07"), status("2026-06-08"), status("2026-06-09")];
    expect(streakEndingAt(days, "2026-06-09")).toBe(3);
    expect(streakEndingAt(days, "2026-06-08")).toBe(2);
    expect(streakEndingAt(days, DAY)).toBe(0);
  });
});

describe("freezes", () => {
  it("gives two a week, Monday to Sunday", () => {
    expect(freezesLeft([], DAY)).toBe(2);
    expect(freezesLeft([status("2026-06-08", "frozen")], DAY)).toBe(1);
    expect(freezesLeft([status("2026-06-08", "frozen"), status("2026-06-14", "frozen")], DAY)).toBe(0);
    // Last Sunday and next Monday are other weeks.
    expect(freezesLeft([status("2026-06-07", "frozen"), status("2026-06-15", "frozen")], DAY)).toBe(2);
  });

  it("never goes below nought", () => {
    const days = [status("2026-06-08", "frozen"), status("2026-06-09", "frozen"), status("2026-06-11", "frozen")];
    expect(freezesLeft(days, DAY)).toBe(0);
  });

  it("offers to cover a missed yesterday and keep the streak", () => {
    const days = [status("2026-06-06"), status("2026-06-07"), status("2026-06-08")];
    expect(freezeOffer(days, DAY)).toEqual({ dates: ["2026-06-09"], streak: 3 });
  });

  it("offers to cover two missed days", () => {
    const days = [status("2026-06-06"), status("2026-06-07")];
    expect(freezeOffer(days, DAY)).toEqual({ dates: ["2026-06-08", "2026-06-09"], streak: 2 });
  });

  it("offers nothing when nothing was missed", () => {
    expect(freezeOffer([status("2026-06-09")], DAY)).toBeNull();
  });

  it("offers nothing when the gap is longer than the week's freezes", () => {
    expect(freezeOffer([status("2026-06-05"), status("2026-06-06")], DAY)).toBeNull();
  });

  it("offers nothing when there was no streak to keep", () => {
    expect(freezeOffer([], DAY)).toBeNull();
    expect(freezeOffer([status("2026-06-08", "frozen")], DAY)).toBeNull();
  });

  it("offers nothing when the week's freezes are spent", () => {
    // Friday 12 June: Monday held, Tuesday and Wednesday frozen, Thursday missed.
    const days = [status("2026-06-08"), status("2026-06-09", "frozen"), status("2026-06-10", "frozen")];
    expect(freezeOffer(days, "2026-06-12")).toBeNull();
  });

  it("counts each week's freezes apart when the gap straddles Monday", () => {
    // Tuesday 16 June: Sunday 14th and Monday 15th missed. One freeze already used last week.
    const days = [status("2026-06-11", "frozen"), status("2026-06-12"), status("2026-06-13")];
    expect(freezeOffer(days, "2026-06-16")).toEqual({ dates: ["2026-06-14", "2026-06-15"], streak: 2 });
  });
});
