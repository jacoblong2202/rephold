import { describe, expect, it } from "vitest";
import {
  findRecord,
  findRecords,
  formatClock,
  formatDuration,
  lastTimeSets,
  liftedLike,
  recordLabel,
  sessionSeconds,
  totalVolumeKg,
  type Bests,
  type SetLike,
} from "@/lib/session";
import { estimate1rm } from "@/lib/units";
import { exercise } from "./fixtures";

const set = (set_number: number, weight_kg: number, reps: number): SetLike => ({ set_number, weight_kg, reps });

/** History as the app builds it from earlier sets of one exercise. */
function bestsFrom(history: [kg: number, reps: number][]): Bests {
  return {
    maxWeight: Math.max(0, ...history.map(([kg]) => kg)),
    best1rm: Math.max(0, ...history.map(([kg, reps]) => Math.round(estimate1rm(kg, reps) * 10) / 10)),
    maxReps: Math.max(0, ...history.map(([, reps]) => reps)),
    repsAt: history,
  };
}

describe("findRecord", () => {
  it("finds nothing in a first session, where there is no history to beat", () => {
    expect(findRecord([set(1, 100, 5)], undefined)).toBeNull();
  });

  it("finds nothing when no sets are logged", () => {
    expect(findRecord([], bestsFrom([[60, 8]]))).toBeNull();
  });

  it("calls a heavier top set a weight record", () => {
    expect(findRecord([set(1, 60, 8), set(2, 62.5, 5)], bestsFrom([[60, 8]]))).toEqual({ set: 2, kind: "weight" });
  });

  it("picks the set with the most reps at the new top weight, the earlier one on a tie", () => {
    const best = bestsFrom([[60, 8]]);
    expect(findRecord([set(1, 65, 3), set(2, 65, 5), set(3, 65, 4)], best)).toEqual({ set: 2, kind: "weight" });
    expect(findRecord([set(1, 65, 5), set(2, 65, 5)], best)).toEqual({ set: 1, kind: "weight" });
  });

  it("does not call a set re-logged from pounds (60 → 60.1 kg) a weight or volume record", () => {
    expect(findRecord([set(1, 60.1, 8)], bestsFrom([[60, 8]]))).toBeNull();
  });

  it("does not call that re-logged set a 1RM record either when reps by weight are unknown", () => {
    const best = { ...bestsFrom([[60, 8]]), repsAt: undefined };
    expect(findRecord([set(1, 60.1, 8)], best)).toBeNull();
  });

  it("calls more reps at a weight done before a volume record", () => {
    expect(findRecord([set(1, 45, 10)], bestsFrom([[45, 9]]))).toEqual({ set: 1, kind: "volume" });
    expect(findRecord([set(1, 45, 9)], bestsFrom([[45, 9]]))).toBeNull();
  });

  it("counts reps done at heavier weights against a lighter set", () => {
    const best = bestsFrom([[50, 10]]);
    expect(findRecord([set(1, 45, 10)], best)).toBeNull();
    expect(findRecord([set(1, 45, 11)], best)).toEqual({ set: 1, kind: "volume" });
  });

  it("shows the volume record that moved the most", () => {
    const best = bestsFrom([
      [60, 5],
      [40, 10],
    ]);
    // 55 × 6 = 330 and 40 × 12 = 480 both beat their history.
    expect(findRecord([set(1, 55, 6), set(2, 40, 12)], best)).toEqual({ set: 2, kind: "volume" });
  });

  it("falls back to estimated 1RM when reps by weight could not be fetched", () => {
    const best: Bests = { maxWeight: 100, best1rm: 110, maxReps: 5 };
    expect(findRecord([set(1, 90, 10)], best)).toEqual({ set: 1, kind: "1rm" });
    // 95 × 5 estimates 110.8: past the 0.2 kg margin over 110.
    expect(findRecord([set(1, 95, 5)], best)).toEqual({ set: 1, kind: "1rm" });
    // 94.4 × 5 estimates 110.1: inside the margin.
    expect(findRecord([set(1, 94.4, 5)], best)).toBeNull();
  });

  it("calls more bodyweight reps than ever a reps record", () => {
    const best = bestsFrom([[0, 10]]);
    expect(findRecord([set(1, 0, 9), set(2, 0, 12), set(3, 0, 12)], best)).toEqual({ set: 2, kind: "reps" });
    expect(findRecord([set(1, 0, 10)], best)).toBeNull();
  });

  it("gives no reps record to a lift that has been loaded before", () => {
    expect(findRecord([set(1, 0, 30)], bestsFrom([[20, 10]]))).toBeNull();
  });

  it("calls a longer hold a record, labelled as a hold", () => {
    const best = bestsFrom([[0, 45]]);
    expect(findRecord([set(1, 0, 60)], best, true)).toEqual({ set: 1, kind: "reps" });
    expect(findRecord([set(1, 0, 45)], best, true)).toBeNull();
    expect(recordLabel("reps", true)).toBe("Longest hold yet");
    expect(recordLabel("reps")).toBe("Most reps yet");
  });

  it("never gives a hold a 1RM or volume record: only more weight counts for a weighted hold", () => {
    const best = bestsFrom([[10, 30]]);
    expect(findRecord([set(1, 10, 60)], best, true)).toBeNull();
    expect(findRecord([set(1, 15, 20)], best, true)).toEqual({ set: 1, kind: "weight" });
  });
});

describe("findRecords", () => {
  it("is empty for a first session", () => {
    expect(findRecords([set(1, 45, 9), set(2, 45, 10)], undefined).size).toBe(0);
  });

  it("marks 45 × 9 then 45 × 10 as two records", () => {
    const found = findRecords([set(1, 45, 9), set(2, 45, 10)], bestsFrom([[45, 8]]));
    expect([...found]).toEqual([
      [1, "volume"],
      [2, "volume"],
    ]);
  });

  it("marks 45 × 10 then 45 × 9 as one record", () => {
    const found = findRecords([set(1, 45, 10), set(2, 45, 9)], bestsFrom([[45, 8]]));
    expect([...found]).toEqual([[1, "volume"]]);
  });

  it("goes by set number, not the order the sets arrive in", () => {
    const found = findRecords([set(2, 45, 9), set(1, 45, 10)], bestsFrom([[45, 8]]));
    expect([...found]).toEqual([[1, "volume"]]);
  });

  it("marks nothing for sets re-logged from pounds at the same reps", () => {
    const found = findRecords([set(1, 60.1, 8), set(2, 60.1, 8)], bestsFrom([[60, 8]]));
    expect(found.size).toBe(0);
  });

  it("marks a new top weight, then more reps at it", () => {
    const found = findRecords([set(1, 45, 9), set(2, 45, 10), set(3, 45, 10)], bestsFrom([[40, 8]]));
    expect([...found]).toEqual([
      [1, "weight"],
      [2, "volume"],
    ]);
  });

  it("marks each longer bodyweight set as it happens", () => {
    const found = findRecords([set(1, 0, 11), set(2, 0, 11), set(3, 0, 13)], bestsFrom([[0, 10]]));
    expect([...found]).toEqual([
      [1, "reps"],
      [3, "reps"],
    ]);
  });

  it("does not change the history it was given", () => {
    const best = bestsFrom([[45, 8]]);
    findRecords([set(1, 45, 9)], best);
    expect(best.repsAt).toEqual([[45, 8]]);
    expect(best.maxReps).toBe(8);
  });
});

describe("clocks and durations", () => {
  it("formatClock", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(247)).toBe("4:07");
    expect(formatClock(3750)).toBe("1:02:30");
    expect(formatClock(-5)).toBe("0:00");
  });

  it("sessionSeconds is null for times that make no sense", () => {
    expect(sessionSeconds("2026-06-01T09:00:00Z", "2026-06-01T09:48:00Z")).toBe(2880);
    expect(sessionSeconds("2026-06-01T09:00:00Z", "2026-06-01T08:00:00Z")).toBeNull();
    expect(sessionSeconds("2026-06-01T09:00:00Z", "2026-06-03T09:00:00Z")).toBeNull();
    expect(sessionSeconds("nonsense", "2026-06-03T09:00:00Z")).toBeNull();
  });

  it("formatDuration", () => {
    expect(formatDuration("2026-06-01T09:00:00Z", "2026-06-01T09:48:00Z")).toBe("48 min");
    expect(formatDuration("2026-06-01T09:00:00Z", "2026-06-01T10:12:00Z")).toBe("1 h 12 min");
    expect(formatDuration("2026-06-01T09:00:00Z", null)).toBeNull();
    expect(formatDuration("2026-06-01T09:00:00Z", "2026-06-01T09:00:10Z")).toBeNull();
    expect(formatDuration("2026-06-01T09:00:00Z", "2026-06-02T09:00:00Z")).toBeNull();
  });
});

describe("liftedLike", () => {
  it("says nothing below a piano's worth", () => {
    expect(liftedLike(449)).toBeNull();
  });

  it("compares the total to something everyday", () => {
    expect(liftedLike(450)).toBe("About the weight of a grand piano.");
    expect(liftedLike(5000)).toBe("About the weight of an elephant.");
    expect(liftedLike(2100)).toBe("About the weight of one and a half family cars.");
    expect(liftedLike(2800)).toBe("About the weight of 2 family cars.");
  });
});

describe("lastTimeSets and totalVolumeKg", () => {
  it("labels last time's sets", () => {
    expect(lastTimeSets([set(1, 91, 10), set(2, 0, 12)], "kg")).toEqual(["91 × 10", "× 12"]);
    expect(lastTimeSets(undefined, "kg")).toEqual([]);
  });

  it("sums weight × reps, leaving out holds and adding a share of bodyweight", () => {
    const info = (name: string) =>
      name === "Plank"
        ? exercise(name, { timed: true, bodyweight: true })
        : name === "Bench"
          ? exercise(name)
          : name === "My pull-up"
            ? exercise(name, { customId: "c1", bodyweight: true, equipment: "bar" })
            : null;
    const sets = [
      { exercise_name: "Bench", weight_kg: 60, reps: 10 },
      { exercise_name: "Plank", weight_kg: 0, reps: 60 },
      { exercise_name: "Unknown", weight_kg: 20, reps: 5 },
    ];
    expect(totalVolumeKg(sets, info, 80)).toBe(700);
    // A custom bar exercise moves the whole of the lifter: 5 × 80 kg.
    expect(totalVolumeKg([{ exercise_name: "My pull-up", weight_kg: 0, reps: 5 }], info, 80)).toBe(400);
    expect(totalVolumeKg([{ exercise_name: "My pull-up", weight_kg: 0, reps: 5 }], info)).toBe(0);
  });
});
