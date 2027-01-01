import { describe, expect, it } from "vitest";
import { liftTrends, recentBests, recordEvents, type LoggedSession, type ProgressSession } from "@/lib/progress";
import { exercise } from "./fixtures";

const info = (name: string) =>
  name === "Plank"
    ? exercise(name, { timed: true, bodyweight: true, equipment: "bodyweight" })
    : name === "Pull-up"
      ? exercise(name, { bodyweight: true, equipment: "bar" })
      : exercise(name);

const day = (date: string, ...sets: [name: string, kg: number, reps: number][]): LoggedSession => ({
  date,
  set_logs: sets.map(([exercise_name, weight_kg, reps]) => ({ exercise_name, weight_kg, reps })),
});

describe("recordEvents", () => {
  it("treats the first session of an exercise as the baseline, not a record", () => {
    expect(recordEvents([day("2026-06-01", ["Bench", 60, 8], ["Bench", 62.5, 5])], info)).toEqual([]);
  });

  it("records a heavier top weight with how far past the old best it went", () => {
    const events = recordEvents(
      [day("2026-06-01", ["Bench", 60, 8]), day("2026-06-08", ["Bench", 60, 8], ["Bench", 62.5, 5], ["Bench", 62.5, 6])],
      info,
    );
    expect(events).toEqual([
      { date: "2026-06-08", name: "Bench", kind: "weight", weightKg: 62.5, reps: 6, timed: false, gain: 2.5 },
    ]);
  });

  it("returns newest first, whatever order the sessions arrive in", () => {
    const events = recordEvents(
      [day("2026-06-15", ["Bench", 65, 5]), day("2026-06-01", ["Bench", 60, 8]), day("2026-06-08", ["Bench", 62.5, 5])],
      info,
    );
    expect(events.map((e) => [e.date, e.gain])).toEqual([
      ["2026-06-15", 2.5],
      ["2026-06-08", 2.5],
    ]);
  });

  it("does not record the same plates read back in pounds (within 0.12 kg)", () => {
    expect(recordEvents([day("2026-06-01", ["Bench", 60, 8]), day("2026-06-08", ["Bench", 60.1, 8])], info)).toEqual([]);
  });

  it("records a step just past the tolerance", () => {
    const events = recordEvents([day("2026-06-01", ["Bench", 60, 8]), day("2026-06-08", ["Bench", 60.25, 8])], info);
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe("weight");
    expect(events[0].gain).toBeCloseTo(0.25, 5);
  });

  it("does not record matching or dropping below the best", () => {
    const events = recordEvents(
      [day("2026-06-01", ["Bench", 60, 8]), day("2026-06-08", ["Bench", 60, 12]), day("2026-06-15", ["Bench", 50, 20])],
      info,
    );
    expect(events).toEqual([]);
  });

  it("compares against the best ever, not the last session", () => {
    const events = recordEvents(
      [day("2026-06-01", ["Bench", 70, 5]), day("2026-06-08", ["Bench", 60, 5]), day("2026-06-15", ["Bench", 65, 5])],
      info,
    );
    expect(events).toEqual([]);
  });

  it("records more reps for an unweighted lift", () => {
    const events = recordEvents(
      [day("2026-06-01", ["Pull-up", 0, 8], ["Pull-up", 0, 10]), day("2026-06-08", ["Pull-up", 0, 12], ["Pull-up", 0, 9])],
      info,
    );
    expect(events).toEqual([
      { date: "2026-06-08", name: "Pull-up", kind: "reps", weightKg: 0, reps: 12, timed: false, gain: 2 },
    ]);
  });

  it("marks a longer hold as timed", () => {
    const events = recordEvents([day("2026-06-01", ["Plank", 0, 45]), day("2026-06-08", ["Plank", 0, 60])], info);
    expect(events).toEqual([
      { date: "2026-06-08", name: "Plank", kind: "reps", weightKg: 0, reps: 60, timed: true, gain: 15 },
    ]);
  });

  it("gives no reps record once a lift has been loaded", () => {
    const events = recordEvents([day("2026-06-01", ["Bench", 60, 8]), day("2026-06-08", ["Bench", 0, 30])], info);
    expect(events).toEqual([]);
  });

  it("records the first time weight is added to a bodyweight lift", () => {
    const events = recordEvents([day("2026-06-01", ["Pull-up", 0, 10]), day("2026-06-08", ["Pull-up", 10, 5])], info);
    expect(events).toEqual([
      { date: "2026-06-08", name: "Pull-up", kind: "weight", weightKg: 10, reps: 5, timed: false, gain: 10 },
    ]);
  });

  it("keeps each exercise's history apart", () => {
    const events = recordEvents(
      [day("2026-06-01", ["Bench", 60, 8]), day("2026-06-08", ["Squat", 100, 5]), day("2026-06-15", ["Bench", 65, 5])],
      info,
    );
    expect(events.map((e) => e.name)).toEqual(["Bench"]);
  });

  it("reads weights that arrive as numeric strings", () => {
    const events = recordEvents(
      [day("2026-06-01", ["Bench", "60.00" as unknown as number, 8]), day("2026-06-08", ["Bench", "62.50" as unknown as number, 5])],
      info,
    );
    expect(events.map((e) => e.gain)).toEqual([2.5]);
  });

  // Each session only has to stay within 0.12 kg of the best so far, and the best moves up with
  // it, so 60 → 60.1 → 60.2 → 60.3 never registers although 60.3 is past the tolerance over 60.
  it("lets the best creep up in sub-tolerance steps without ever recording (current behaviour)", () => {
    const events = recordEvents(
      [
        day("2026-06-01", ["Bench", 60, 8]),
        day("2026-06-08", ["Bench", 60.1, 8]),
        day("2026-06-15", ["Bench", 60.2, 8]),
        day("2026-06-22", ["Bench", 60.3, 8]),
      ],
      info,
    );
    expect(events).toEqual([]);
  });
});

describe("recentBests", () => {
  it("lists each workout's top weight, oldest first", () => {
    const bests = recentBests([
      day("2026-06-15", ["Bench", 65, 5]),
      day("2026-06-01", ["Bench", 55, 8], ["Bench", 60, 8]),
      day("2026-06-08", ["Bench", 62.5, 5]),
    ]);
    expect(bests.get("Bench")).toEqual({ weighted: true, values: [60, 62.5, 65] });
  });

  it("keeps only the last few workouts", () => {
    const sessions = Array.from({ length: 10 }, (_, i) => day(`2026-06-${String(i + 1).padStart(2, "0")}`, ["Bench", 50 + i, 5]));
    expect(recentBests(sessions).get("Bench")?.values).toEqual([52, 53, 54, 55, 56, 57, 58, 59]);
    expect(recentBests(sessions, 3).get("Bench")?.values).toEqual([57, 58, 59]);
  });

  it("follows reps for a lift that was never loaded", () => {
    const bests = recentBests([day("2026-06-01", ["Pull-up", 0, 8], ["Pull-up", 0, 10]), day("2026-06-08", ["Pull-up", 0, 12])]);
    expect(bests.get("Pull-up")).toEqual({ weighted: false, values: [10, 12] });
  });

  it("skips a workout where a loaded lift was logged with no weight", () => {
    const bests = recentBests([
      day("2026-06-01", ["Bench", 60, 8]),
      day("2026-06-08", ["Bench", 0, 20]),
      day("2026-06-15", ["Bench", 62.5, 5]),
    ]);
    expect(bests.get("Bench")).toEqual({ weighted: true, values: [60, 62.5] });
  });

  it("has nothing for an exercise never logged", () => {
    expect(recentBests([]).size).toBe(0);
    expect(recentBests([day("2026-06-01", ["Bench", 60, 8])]).has("Squat")).toBe(false);
  });
});

describe("liftTrends", () => {
  const full = (date: string, ...sets: [string, number, number][]): ProgressSession => ({
    id: date,
    date,
    completed_at: `${date}T10:00:00Z`,
    workout_name: "Push",
    set_logs: sets.map(([exercise_name, weight_kg, reps], i) => ({ exercise_name, weight_kg, reps, set_number: i + 1, band: null })),
  });

  it("tracks estimated 1RM for weighted lifts, reps for bodyweight, seconds for holds", () => {
    const trends = liftTrends(
      [
        full("2026-06-08", ["Bench", 60, 30], ["Pull-up", 0, 12], ["Plank", 0, 60]),
        full("2026-06-01", ["Bench", 50, 30], ["Pull-up", 0, 10], ["Plank", 0, 45]),
      ],
      info,
      "2026-06-10",
    );
    expect(trends).toEqual([
      { name: "Bench", kind: "weight", points: [{ date: "2026-06-01", value: 100 }, { date: "2026-06-08", value: 120 }], latest: 120, change: 20 },
      { name: "Plank", kind: "hold", points: [{ date: "2026-06-01", value: 45 }, { date: "2026-06-08", value: 60 }], latest: 60, change: 15 },
      { name: "Pull-up", kind: "reps", points: [{ date: "2026-06-01", value: 10 }, { date: "2026-06-08", value: 12 }], latest: 12, change: 2 },
    ]);
  });

  it("leaves out sessions outside the window and barbell lifts logged with no weight", () => {
    const trends = liftTrends(
      [full("2026-06-08", ["Squat", 0, 10]), full("2026-01-01", ["Bench", 50, 5]), full("2026-06-20", ["Bench", 50, 5])],
      info,
      "2026-06-10",
    );
    expect(trends).toEqual([]);
  });
});
