import { addDays, fromISO } from "./dates";
import type { Unit } from "./units";

/** Body weight is always stored in kilograms and shown to one decimal in the user's unit. */
const LB_PER_KG = 2.2046226218;

const round = (n: number, places: number) => {
  const f = 10 ** places;
  return Math.round(n * f) / f;
};

export type WeighIn = { id: string; date: string; weight_kg: number };

export const bodyWeightIn = (kg: number, unit: Unit) => round(Number(kg) * (unit === "kg" ? 1 : LB_PER_KG), 1);
export const bodyWeightToKg = (value: number, unit: Unit) => round(unit === "kg" ? value : value / LB_PER_KG, 2);

/** "68.8", always one decimal. */
export const bodyWeightNumber = (kg: number, unit: Unit) => bodyWeightIn(kg, unit).toFixed(1);
/** "68.8 kg". */
export const formatBodyWeight = (kg: number, unit: Unit) => `${bodyWeightNumber(kg, unit)} ${unit}`;

/** What can be typed, in the shown unit. Matches the 20–400 kg the database accepts. */
export const WEIGHT_LIMITS: Record<Unit, { min: number; max: number }> = {
  kg: { min: 20, max: 400 },
  lb: { min: 45, max: 880 },
};
/** One tap of − / + on the goal. */
export const GOAL_STEP: Record<Unit, number> = { kg: 0.5, lb: 1 };

export type WeightRange = "7d" | "30d" | "3m" | "all";
export const RANGE_DAYS: Record<Exclude<WeightRange, "all">, number> = { "7d": 7, "30d": 30, "3m": 90 };

/** The first day a range covers, or null for everything. */
export const rangeStart = (range: WeightRange, today: string) =>
  range === "all" ? null : addDays(today, -(RANGE_DAYS[range] - 1));

/**
 * What the latest weigh-in is measured against: the last one from 30 or more days
 * before it, else the very first. Null when there is nothing earlier.
 */
export function comparison(weighIns: WeighIn[]): { from: WeighIn; monthAgo: boolean } | null {
  if (weighIns.length < 2) return null;
  const latest = weighIns[weighIns.length - 1];
  const cutoff = addDays(latest.date, -30);
  const earlier = weighIns.filter((w) => w.date <= cutoff);
  if (earlier.length > 0) return { from: earlier[earlier.length - 1], monthAgo: true };
  return { from: weighIns[0], monthAgo: false };
}

// ── on the way to a goal ────────────────────────────────────────────────

/** Weigh-ins this far back say where the weight is heading. */
const TREND_DAYS = 28;
/** Fewer weigh-ins than this, or over fewer days, is daily noise rather than a trend. */
const TREND_MIN = 3;
export const TREND_MIN_SPAN = 10;
/** Further off than this, a date says nothing useful. */
const FURTHEST_DAYS = 730;
/** Slower than 50 g a week is holding steady. */
const STEADY_KG_A_DAY = 0.05 / 7;
/** Closer than this to the goal is at it. */
const AT_GOAL_KG = 0.25;

const daysBetween = (from: string, to: string) =>
  Math.round((fromISO(to).getTime() - fromISO(from).getTime()) / 86_400_000);

export type GoalOutlook = {
  /** How much of the way from the first weigh-in to the goal is covered, 0–1. */
  share: number;
  /** Kilograms still to go, always positive. */
  leftKg: number;
  reached: boolean;
  /**
   * The date on show. "trend" is worked out from recent weigh-ins, "plan" is the one
   * onboarding gave. Null when there is neither yet.
   */
  date: { on: string; from: "trend" | "plan" } | null;
};

/** A straight line through the recent weigh-ins: kilograms a day, and where it puts today. */
function trend(weighIns: WeighIn[], today: string): { perDay: number; nowKg: number } | null {
  const recent = weighIns.filter((w) => w.date <= today && w.date > addDays(today, -TREND_DAYS));
  if (recent.length < TREND_MIN) return null;
  if (daysBetween(recent[0].date, recent[recent.length - 1].date) < TREND_MIN_SPAN) return null;
  const x = recent.map((w) => daysBetween(today, w.date));
  const y = recent.map((w) => Number(w.weight_kg));
  const mx = x.reduce((a, b) => a + b, 0) / x.length;
  const my = y.reduce((a, b) => a + b, 0) / y.length;
  const spread = x.reduce((sum, v) => sum + (v - mx) ** 2, 0);
  const perDay = x.reduce((sum, v, i) => sum + (v - mx) * (y[i] - my), 0) / spread;
  return { perDay, nowKg: my - perDay * mx };
}

/** Where the weigh-ins stand against a goal weight. Null before the first weigh-in. */
export function goalOutlook(
  weighIns: WeighIn[],
  goalKg: number,
  goalDate: string | null,
  today: string,
): GoalOutlook | null {
  const latest = weighIns[weighIns.length - 1];
  if (!latest) return null;
  const nowKg = Number(latest.weight_kg);
  const startKg = Number(weighIns[0].weight_kg);
  const whole = goalKg - startKg;
  const left = goalKg - nowKg;
  // Going past the goal is reaching it.
  const passed = Math.abs(whole) >= AT_GOAL_KG && Math.sign(left) !== Math.sign(whole);
  const reached = Math.abs(left) < AT_GOAL_KG || passed;
  const share = reached ? 1 : Math.abs(whole) < AT_GOAL_KG ? 0 : Math.max(0, Math.min(1, (nowKg - startKg) / whole));

  let date: GoalOutlook["date"] = null;
  if (!reached) {
    const line = trend(weighIns, today);
    const gap = line ? goalKg - line.nowKg : 0;
    if (line && Math.abs(line.perDay) >= STEADY_KG_A_DAY && Math.sign(line.perDay) === Math.sign(gap)) {
      const days = Math.max(1, Math.ceil(gap / line.perDay));
      if (days <= FURTHEST_DAYS) date = { on: addDays(today, days), from: "trend" };
    }
    if (!date && goalDate && goalDate > today) date = { on: goalDate, from: "plan" };
  }
  return { share, leftKg: Math.abs(left), reached, date };
}

/** Days since the last weigh-in. Null when there has never been one. */
export const daysSinceWeighIn = (weighIns: WeighIn[], today: string) =>
  weighIns.length === 0 ? null : daysBetween(weighIns[weighIns.length - 1].date, today);

/**
 * The planned date for a changed goal, at the pace the old date implied. Null when the
 * old goal had no date, or the new one is the other way.
 */
export function movedGoalDate(
  weighIns: WeighIn[],
  oldGoalKg: number,
  newGoalKg: number,
  goalDate: string | null,
  today: string,
): string | null {
  const latest = weighIns[weighIns.length - 1];
  if (!latest || !goalDate || goalDate <= today) return null;
  const was = oldGoalKg - Number(latest.weight_kg);
  const now = newGoalKg - Number(latest.weight_kg);
  if (Math.abs(was) < AT_GOAL_KG || Math.sign(was) !== Math.sign(now)) return null;
  const days = Math.round((daysBetween(today, goalDate) * now) / was);
  return days >= 1 && days <= FURTHEST_DAYS ? addDays(today, days) : null;
}

/**
 * How far the latest weigh-in is from where the weight stood `days` ago: the last weigh-in on
 * or before that day. `null` days means the very first weigh-in. Null when there is nothing
 * that far back to compare with.
 */
export function changeOver(weighIns: WeighIn[], days: number | null, today: string): number | null {
  const latest = weighIns[weighIns.length - 1];
  if (!latest || weighIns.length < 2) return null;
  const from =
    days === null ? weighIns[0] : weighIns.filter((w) => w.date <= addDays(today, -days)).at(-1);
  if (!from || from.id === latest.id) return null;
  return Number(latest.weight_kg) - Number(from.weight_kg);
}
