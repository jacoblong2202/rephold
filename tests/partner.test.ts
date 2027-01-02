import { describe, expect, it } from "vitest";
import { dayShare, fillOf, formatLifted, toSide, weightChange, weightShape, type PartnerRow } from "@/lib/partner";

const row = (over: Partial<PartnerRow> = {}): PartnerRow => ({
  user_id: "a",
  name: "Maya",
  avatar: null,
  me: false,
  streak: 9,
  planned_today: "Pull",
  trained_today: false,
  session_today: null,
  calories: 1520,
  calorie_target: 2000,
  protein: 65,
  protein_target: 130,
  fat: 52,
  fat_target: 65,
  week: ["done", "done", "rest", "done", "planned", "rest", "rest"],
  lifted_kg: 9800,
  weights: [
    { d: "2026-12-05", kg: 65.1 },
    { d: "2027-01-02", kg: 64.2 },
  ],
  ...over,
});

describe("a partner's day", () => {
  it("weighs the planned workout and protein equally, as the ring on Home does", () => {
    expect(dayShare(row())).toBe(0.25);
    expect(dayShare(row({ trained_today: true }))).toBe(0.75);
    expect(dayShare(row({ trained_today: true, protein: 400 }))).toBe(1);
  });

  it("leaves training out on a rest day", () => {
    expect(dayShare(row({ planned_today: null }))).toBe(0.5);
    expect(dayShare(row({ planned_today: null, trained_today: true }))).toBe(0.5);
  });

  it("is made ready to draw", () => {
    const side = toSide(row({ trained_today: true, session_today: "Pull day" }));
    expect(side).toMatchObject({ shown: "Maya", pct: 75, workout: "Pull day", trained: true, liftedKg: 9800 });
    expect(side.weights).toEqual([
      { date: "2026-12-05", kg: 65.1 },
      { date: "2027-01-02", kg: 64.2 },
    ]);
  });

  it("stands in for a missing name, and calls the reader You", () => {
    expect(toSide(row({ name: "  " })).shown).toBe("Your partner");
    expect(toSide(row({ me: true })).shown).toBe("You");
  });

  it("reads a week it doesn't understand as rest, and weights it can't read as none", () => {
    const side = toSide(row({ week: ["done", "nonsense"], weights: "oops" }));
    expect(side.week).toEqual(["done", "rest", "rest", "rest", "rest", "rest", "rest"]);
    expect(side.weights).toEqual([]);
  });
});

describe("the gauges", () => {
  it("fill towards the goal and stop at full", () => {
    expect(fillOf(1520, 2000)).toBe(76);
    expect(fillOf(2600, 2000)).toBe(100);
  });

  it("stay empty without a goal", () => {
    expect(fillOf(1520, null)).toBe(0);
  });
});

describe("weight over 30 days", () => {
  const weights = toSide(row()).weights;

  it("changes from the first weigh-in to the last", () => {
    expect(weightChange(weights)).toBeCloseTo(-0.9);
    expect(weightChange(weights.slice(0, 1))).toBeNull();
  });

  it("draws a line only with two weigh-ins or more", () => {
    expect(weightShape(weights.slice(0, 1), 147, 60)).toBeNull();
    const shape = weightShape(weights, 147, 60);
    expect(shape?.line.startsWith("M0.00,")).toBe(true);
    expect(shape?.area.endsWith("L147 60 L0 60 Z")).toBe(true);
  });
});

describe("weight lifted", () => {
  it("is in tonnes from a thousand kilograms", () => {
    expect(formatLifted(14200, "kg")).toBe("14.2 t");
    expect(formatLifted(640, "kg")).toBe("640 kg");
  });

  it("stays in pounds for someone who lifts in pounds", () => {
    expect(formatLifted(1000, "lb")).toBe("2,205 lb");
  });
});
