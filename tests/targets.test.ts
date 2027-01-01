import { describe, expect, it } from "vitest";
import { MACRO_TONE } from "@/lib/macros";
import {
  activityFactor,
  CALORIE_FLOOR,
  cmToFeet,
  feetToCm,
  maintenanceCalories,
  planTargets,
  proteinWeightKg,
  restingCalories,
  type Body,
} from "@/lib/targets";

const man: Body = { sex: "male", age: 30, heightCm: 180, weightKg: 80 };
const TODAY = "2026-06-01";

describe("the sums", () => {
  it("restingCalories follows Mifflin-St Jeor", () => {
    expect(restingCalories(man)).toBe(1780);
    expect(restingCalories({ sex: "female", age: 30, heightCm: 165, weightKg: 60 })).toBe(1320.25);
  });

  it("activityFactor steps up with training days", () => {
    expect([0, 1, 3, 4, 5, 6, 7].map(activityFactor)).toEqual([1.2, 1.375, 1.375, 1.55, 1.55, 1.725, 1.725]);
    expect(activityFactor(-1)).toBe(1.2);
  });

  it("maintenanceCalories is the two multiplied", () => {
    expect(maintenanceCalories(man, 4)).toBeCloseTo(2759, 6);
  });

  it("proteinWeightKg counts only a quarter of the weight above a BMI of 25", () => {
    expect(proteinWeightKg({ heightCm: 180, weightKg: 80 })).toBe(80);
    expect(proteinWeightKg({ heightCm: 180, weightKg: 81 })).toBeCloseTo(81, 6);
    expect(proteinWeightKg({ heightCm: 180, weightKg: 110 })).toBeCloseTo(88.25, 6);
  });

  it("converts feet and inches", () => {
    expect(feetToCm(5, 11)).toBe(180);
    expect(feetToCm(6, 0)).toBe(183);
    expect(cmToFeet(180)).toEqual({ feet: 5, inches: 11 });
    expect(cmToFeet(182)).toEqual({ feet: 6, inches: 0 });
    expect(cmToFeet(183)).toEqual({ feet: 6, inches: 0 });
  });
});

describe("planTargets", () => {
  it("plans a standard cut", () => {
    const plan = planTargets({ body: man, goalKg: 75, pace: "standard", trainingDays: 4, today: TODAY });
    expect(plan).toEqual({
      direction: "lose",
      maintenance: 2759,
      calories: 2210,
      protein: 130,
      carbs: 255,
      fat: 75,
      weeklyKg: 0.5,
      weeks: 10,
      goalDate: "2026-08-10",
      limited: null,
    });
  });

  it("holds at maintenance with no goal, and with a goal within a quarter kilo", () => {
    const hold = planTargets({ body: man, goalKg: null, pace: "fast", trainingDays: 4, today: TODAY });
    expect(hold).toMatchObject({
      direction: "hold",
      calories: 2760,
      protein: 130,
      weeklyKg: 0,
      weeks: null,
      goalDate: null,
      limited: null,
    });
    expect(planTargets({ body: man, goalKg: 79.8, pace: "fast", trainingDays: 4, today: TODAY }).direction).toBe("hold");
    expect(planTargets({ body: man, goalKg: 80.2, pace: "fast", trainingDays: 4, today: TODAY }).direction).toBe("hold");
    expect(planTargets({ body: man, goalKg: 79.75, pace: "fast", trainingDays: 4, today: TODAY }).direction).toBe("lose");
  });

  it("gains at half the pace, with more protein", () => {
    const plan = planTargets({ body: man, goalKg: 85, pace: "fast", trainingDays: 4, today: TODAY });
    expect(plan).toMatchObject({ direction: "gain", weeklyKg: 0.375, calories: 3170, protein: 145, limited: null });
    expect(plan.weeks).toBeCloseTo(13.333, 3);
    // 93.3 days, rounded up.
    expect(plan.goalDate).toBe("2026-09-03");
  });

  it("slows a cut to 1% of bodyweight a week", () => {
    const body: Body = { sex: "male", age: 25, heightCm: 170, weightKg: 60 };
    const plan = planTargets({ body, goalKg: 55, pace: "fast", trainingDays: 6, today: TODAY });
    expect(plan.limited).toBe("rate");
    expect(plan.weeklyKg).toBeCloseTo(0.6, 10);
    expect(plan.calories).toBe(2000);
    expect(plan.weeks).toBeCloseTo(8.333, 3);
    expect(plan.goalDate).toBe("2026-07-30");
  });

  it("never plans under the calorie floor, and slows the pace to match", () => {
    const body: Body = { sex: "female", age: 30, heightCm: 160, weightKg: 50 };
    const plan = planTargets({ body, goalKg: 45, pace: "fast", trainingDays: 0, today: TODAY });
    expect(plan.limited).toBe("floor");
    expect(plan.calories).toBe(CALORIE_FLOOR.female);
    expect(plan.weeklyKg).toBeCloseTo(0.2062, 4);
    expect(plan.goalDate).not.toBeNull();
    expect(plan.goalDate! > TODAY).toBe(true);
  });

  it("gives no date when the floor is at or above maintenance", () => {
    const body: Body = { sex: "female", age: 70, heightCm: 150, weightKg: 40 };
    const plan = planTargets({ body, goalKg: 38, pace: "steady", trainingDays: 0, today: TODAY });
    expect(plan.maintenance).toBe(992);
    expect(plan).toMatchObject({ direction: "lose", calories: 1200, weeklyKg: 0, weeks: null, goalDate: null, limited: "floor" });
  });

  it("works protein out on adjusted weight for a heavier body", () => {
    const plan = planTargets({ body: { ...man, weightKg: 110 }, goalKg: 95, pace: "standard", trainingDays: 3, today: TODAY });
    // 88.25 kg × 1.6 = 141.2, to the nearest 5.
    expect(plan.protein).toBe(140);
  });

  it("keeps the macros within a few calories of the total", () => {
    for (const goalKg of [70, 75, null, 85, 90]) {
      const plan = planTargets({ body: man, goalKg, pace: "standard", trainingDays: 4, today: TODAY });
      const fromMacros = plan.protein * 4 + plan.carbs * 4 + plan.fat * 9;
      expect(Math.abs(fromMacros - plan.calories)).toBeLessThanOrEqual(45);
    }
  });
});

describe("MACRO_TONE", () => {
  it("has a colour set for each macro", () => {
    expect(Object.keys(MACRO_TONE).sort()).toEqual(["carbs", "fat", "protein"]);
    expect(MACRO_TONE.protein.bar).toBe("bg-protein");
  });
});
