import { describe, expect, it } from "vitest";
import { computeDay, computeStreak, dayPercent, freezeOffer, freezesLeft, streakEndingAt } from "@/lib/day";
import { dayInput, habit, habitLog, meal, move, session, status, workout } from "./fixtures";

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
      habitsDone: 0,
      progress: 0,
      complete: false,
      full: false,
      firstDay: false,
    });
    expect(day.scheduled).toEqual([]);
    expect(day.activeHabits).toEqual([]);
  });

  it("a rest day with no habits is all about food", () => {
    const day = computeDay(dayInput({ proteinLogs: [meal(DAY, 60), meal(DAY, 40), meal("2026-06-09", 500)] }), DAY);
    expect(day.proteinTotal).toBe(100);
    expect(day).toMatchObject({ proteinHit: true, progress: 1, complete: true, full: true });
  });

  it("counts at exactly 80%", () => {
    const at = computeDay(dayInput({ proteinLogs: [meal(DAY, 80)] }), DAY);
    expect(at.progress).toBeCloseTo(0.8, 10);
    expect(at).toMatchObject({ complete: true, full: false });
    const under = computeDay(dayInput({ proteinLogs: [meal(DAY, 79)] }), DAY);
    expect(under.complete).toBe(false);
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
    expect(untrained).toMatchObject({ trained: false, progress: 0.25, complete: false });

    const trained = computeDay({ ...input, sessions: [session(DAY, true)] }, DAY);
    expect(trained).toMatchObject({ trained: true, progress: 0.75, complete: false, full: false });
  });

  it("a started but unfinished session is not trained, though it is the day's session", () => {
    const day = computeDay(dayInput({ workouts: [workout("push", [WEDNESDAY])], sessions: [session(DAY, false)] }), DAY);
    expect(day.trained).toBe(false);
    expect(day.session?.id).toBe(`session-${DAY}`);
    expect(day.progress).toBe(0);
  });

  it("prefers the finished session when the day has two", () => {
    const day = computeDay(dayInput({ sessions: [session(DAY, false, "open"), session(DAY, true, "done")] }), DAY);
    expect(day.session?.id).toBe("done");
    expect(day.trained).toBe(true);
  });

  it("training on a rest day adds nothing to the share, which stays about food", () => {
    const day = computeDay(dayInput({ sessions: [session(DAY, true)], proteinLogs: [meal(DAY, 50)] }), DAY);
    expect(day).toMatchObject({ restDay: true, trained: true, progress: 0.5, complete: false });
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

  it("training, food and habits each carry a third", () => {
    const day = computeDay(
      dayInput({
        workouts: [workout("push", [WEDNESDAY])],
        sessions: [session(DAY, true)],
        proteinLogs: [meal(DAY, 120)],
        habits: [habit("read"), habit("stretch")],
        habitLogs: [habitLog("read", DAY), habitLog("stretch", "2026-06-09")],
      }),
      DAY,
    );
    expect(day.habitsDone).toBe(1);
    expect([...day.tickedHabitIds]).toEqual(["read"]);
    expect(day.progress).toBeCloseTo(2.5 / 3, 10);
    expect(day).toMatchObject({ complete: true, full: false });
    expect(dayPercent(day.progress)).toBe(83);
  });

  it("is full only when everything planned is done", () => {
    const day = computeDay(
      dayInput({
        workouts: [workout("push", [WEDNESDAY])],
        sessions: [session(DAY, true)],
        proteinLogs: [meal(DAY, 100)],
        habits: [habit("read")],
        habitLogs: [habitLog("read", DAY)],
      }),
      DAY,
    );
    expect(day).toMatchObject({ full: true, complete: true, progress: 1, habitsDone: 1 });
  });

  it("holds the ring at 99% until the day is full", () => {
    const day = computeDay(dayInput({ proteinLogs: [meal(DAY, 99.6)] }), DAY);
    expect(day).toMatchObject({ full: false, progress: 0.99, complete: true });
  });

  it("leaves out habits that are paused, not due that weekday, or not started yet", () => {
    const day = computeDay(
      dayInput({
        proteinLogs: [meal(DAY, 100)],
        habits: [
          habit("paused", { active: false }),
          habit("mondays", { weekdays: [1] }),
          habit("later", { start_date: "2026-06-11" }),
        ],
      }),
      DAY,
    );
    expect(day.activeHabits).toEqual([]);
    expect(day).toMatchObject({ full: true, progress: 1 });
  });

  it("moves the ring by part of a counted habit", () => {
    const water = habit("water", { target: 2000, unit: "ml" });
    const half = computeDay(dayInput({ proteinLogs: [meal(DAY, 100)], habits: [water], habitLogs: [habitLog("water", DAY, 1000)] }), DAY);
    expect(half.habitsDone).toBe(0);
    expect(half.amounts.get("water")).toBe(1000);
    expect(half).toMatchObject({ progress: 0.75, complete: false, full: false });

    const done = computeDay(dayInput({ proteinLogs: [meal(DAY, 100)], habits: [water], habitLogs: [habitLog("water", DAY, 2500)] }), DAY);
    expect(done).toMatchObject({ habitsDone: 1, full: true, progress: 1 });
  });

  it("reads a counted habit's log with no amount as a tick from before it was counted", () => {
    const day = computeDay(
      dayInput({ habits: [habit("water", { target: 2000 })], habitLogs: [habitLog("water", DAY, null)] }),
      DAY,
    );
    expect(day.habitsDone).toBe(1);
    expect(day.amounts.get("water")).toBe(2000);
  });

  it("ignores logs for habits it does not know", () => {
    const day = computeDay(dayInput({ habitLogs: [habitLog("gone", DAY)] }), DAY);
    expect(day.tickedHabitIds.size).toBe(0);
  });

  it("counts the first day with one thing logged, and not with nothing", () => {
    const profile = { protein_target_g: 100, first_day: DAY };
    const started = computeDay(dayInput({ profile, workouts: [workout("push", [WEDNESDAY])], proteinLogs: [meal(DAY, 5)] }), DAY);
    expect(started).toMatchObject({ firstDay: true, complete: true, full: false });
    expect(started.progress).toBeCloseTo(0.025, 10);

    const nothing = computeDay(dayInput({ profile }), DAY);
    expect(nothing).toMatchObject({ firstDay: true, complete: false });

    const nextDay = computeDay(dayInput({ profile, proteinLogs: [meal("2026-06-11", 5)] }), "2026-06-11");
    expect(nextDay).toMatchObject({ firstDay: false, complete: false });
  });

  it("does not divide by a zero protein target", () => {
    const day = computeDay(dayInput({ profile: { protein_target_g: 0, first_day: null } }), DAY);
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
