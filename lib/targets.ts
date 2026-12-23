/**
 * The sums behind onboarding's "Your numbers": daily calories, protein, carbs and fat,
 * and the date a goal weight could be reached. Fixed rules, no model. Everything here
 * is an estimate. The date is worked out again from real weigh-ins (`goalOutlook` in lib/weight.ts).
 */
import { addDays } from "./dates";

export type Sex = "male" | "female";
export type Pace = "steady" | "standard" | "fast";
export type Direction = "lose" | "gain" | "hold";

export type Body = {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
};

/** Kilograms a week when losing. Gaining goes at half the speed, so more of it is muscle. */
export const PACE_KG: Record<Pace, number> = {
  steady: 0.25,
  standard: 0.5,
  fast: 0.75,
};
export const PACES: Pace[] = ["steady", "standard", "fast"];

const KCAL_PER_KG = 7700;
/** Daily calories never go under this, whatever pace is asked for. */
export const CALORIE_FLOOR: Record<Sex, number> = { male: 1500, female: 1200 };
/** Losing faster than this share of bodyweight a week costs muscle. */
const MAX_WEEKLY_SHARE = 0.01;
/** Closer than this to the goal counts as already there. */
const AT_GOAL_KG = 0.25;

/**
 * Protein, in grams for each kilogram a day. The UK reference for an adult who doesn't
 * train is 0.75. People who lift are advised 1.4 to 2.0, and the gain in muscle from eating
 * more levels off at about 1.6 (Morton et al. 2018, 49 trials). While losing weight, 1.2 to
 * 1.6 keeps muscle and holds off hunger (Leidy et al. 2015). So: 1.6 when losing or holding,
 * a little more when eating to grow. Going higher only pays for lean people cutting hard,
 * which this app doesn't plan for; anyone who wants more can raise it in Diet, Goals.
 */
export const PROTEIN_PER_KG: Record<Direction, number> = {
  lose: 1.6,
  hold: 1.6,
  gain: 1.8,
};

/** The top of the healthy range, used as the weight protein is worked out on. */
const REFERENCE_BMI = 25;
/** How much of any weight above that still counts: it is mostly fat, which needs little protein. */
const EXCESS_SHARE = 0.25;

/**
 * The weight protein is worked out on. Muscle needs protein and body fat doesn't, so
 * grams for each kilogram of everything overshoots for anyone carrying extra weight:
 * 110 kg at 1.6 would be 176 g. Above a BMI of 25 only a quarter of the extra counts,
 * the "adjusted body weight" dietitians use.
 */
export function proteinWeightKg({ heightCm, weightKg }: Pick<Body, "heightCm" | "weightKg">) {
  const reference = REFERENCE_BMI * (heightCm / 100) ** 2;
  return weightKg <= reference ? weightKg : reference + (weightKg - reference) * EXCESS_SHARE;
}

/**
 * Fat as a share of the day's calories. Guidelines put it between 20% and 35%; a share
 * follows the size of the diet, where grams for each kilogram did not.
 */
const FAT_SHARE = 0.3;

const roundTo = (n: number, step: number) => Math.round(n / step) * step;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Mifflin-St Jeor: calories burned in a day at rest. */
export const restingCalories = ({ sex, age, heightCm, weightKg }: Body) =>
  10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);

/** How much a week of training lifts that, by sessions a week. */
export const activityFactor = (trainingDays: number) =>
  trainingDays <= 0 ? 1.2 : trainingDays <= 3 ? 1.375 : trainingDays <= 5 ? 1.55 : 1.725;

export const maintenanceCalories = (body: Body, trainingDays: number) =>
  restingCalories(body) * activityFactor(trainingDays);

export type Targets = {
  direction: Direction;
  /** Calories that would hold today's weight. */
  maintenance: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Kilograms a week actually planned, always positive. Zero when holding. */
  weeklyKg: number;
  /** Null when holding, or when the goal can't be reached safely at any pace. */
  goalDate: string | null;
  weeks: number | null;
  /** Why the pace is slower than the one asked for, when it is. */
  limited: "floor" | "rate" | null;
};

export function planTargets({
  body,
  goalKg,
  pace,
  trainingDays,
  today,
}: {
  body: Body;
  /** Null to hold today's weight. */
  goalKg: number | null;
  pace: Pace;
  trainingDays: number;
  today: string;
}): Targets {
  const maintenance = maintenanceCalories(body, trainingDays);
  const gap = goalKg === null ? 0 : goalKg - body.weightKg;
  const direction: Direction = Math.abs(gap) < AT_GOAL_KG ? "hold" : gap < 0 ? "lose" : "gain";

  let weeklyKg = 0;
  let calories = maintenance;
  let limited: Targets["limited"] = null;

  if (direction === "lose") {
    weeklyKg = PACE_KG[pace];
    const fastest = body.weightKg * MAX_WEEKLY_SHARE;
    if (weeklyKg > fastest) {
      weeklyKg = fastest;
      limited = "rate";
    }
    calories = maintenance - (weeklyKg * KCAL_PER_KG) / 7;
    const floor = CALORIE_FLOOR[body.sex];
    if (calories < floor) {
      calories = floor;
      weeklyKg = Math.max(0, ((maintenance - floor) * 7) / KCAL_PER_KG);
      limited = "floor";
    }
  } else if (direction === "gain") {
    weeklyKg = PACE_KG[pace] / 2;
    calories = maintenance + (weeklyKg * KCAL_PER_KG) / 7;
  }

  calories = clamp(roundTo(calories, 10), 800, 8000);
  const protein = clamp(roundTo(proteinWeightKg(body) * PROTEIN_PER_KG[direction], 5), 40, 300);
  const fat = clamp(roundTo((calories * FAT_SHARE) / 9, 5), 30, 400);
  // Carbohydrate is what is left, the fuel for training.
  const carbs = clamp(roundTo((calories - protein * 4 - fat * 9) / 4, 5), 0, 1000);

  // Under 50 g a week isn't a plan with a date.
  const reachable = direction !== "hold" && weeklyKg >= 0.05;
  const weeks = reachable ? Math.abs(gap) / weeklyKg : null;

  return {
    direction,
    maintenance: Math.round(maintenance),
    calories,
    protein,
    carbs,
    fat,
    weeklyKg,
    weeks,
    goalDate: weeks === null ? null : addDays(today, Math.ceil(weeks * 7)),
    limited,
  };
}

/** Feet and inches to centimetres, and back, for people who think in imperial. */
export const feetToCm = (feet: number, inches: number) => Math.round((feet * 12 + inches) * 2.54);
export const cmToFeet = (cm: number) => {
  const total = Math.round(cm / 2.54);
  return { feet: Math.floor(total / 12), inches: total % 12 };
};
