import { smoothPath } from "./curve";
import type { Database } from "./database.types";
import { dayPercent } from "./day";
import { fromKg, type Unit } from "./units";

export type PartnerRow = Database["public"]["Functions"]["partner_view"]["Returns"][number];

/** A day of someone's training week: a workout finished, one still to come, or neither. */
export type WeekMark = "done" | "planned" | "rest";

/** One side of the partner page: what `partner_view` sent, made ready to draw. */
export type Side = {
  id: string;
  me: boolean;
  /** The name to show: theirs, or a stand-in when they haven't set one. */
  shown: string;
  avatar: string | null;
  streak: number;
  /** How far today has got, 0 to 100, by the same rule as the ring on Home. */
  pct: number;
  calories: number;
  calorieGoal: number | null;
  protein: number;
  proteinGoal: number;
  fat: number;
  fatGoal: number | null;
  /** Monday to Sunday. */
  week: WeekMark[];
  /** Today's workout, done or planned. Null on a rest day with nothing logged. */
  workout: string | null;
  trained: boolean;
  liftedKg: number;
  /** Weigh-ins over the last 30 days, oldest first. */
  weights: { date: string; kg: number }[];
};

const isMark = (value: string): value is WeekMark => value === "done" || value === "planned" || value === "rest";

function readWeights(value: unknown): Side["weights"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((w) => {
    const date = typeof w?.d === "string" ? w.d : null;
    const kg = Number(w?.kg);
    return date && Number.isFinite(kg) && kg > 0 ? [{ date, kg }] : [];
  });
}

/**
 * Today as a share of what was planned, as `computeDay` works it out: the planned workout and
 * protein against its target carry the same weight, and training is left out on a rest day.
 */
export function dayShare(row: Pick<PartnerRow, "planned_today" | "trained_today" | "protein" | "protein_target">): number {
  const rest = row.planned_today === null;
  const eaten = Math.min(Number(row.protein) / Math.max(row.protein_target, 1), 1);
  return rest ? eaten : ((row.trained_today ? 1 : 0) + eaten) / 2;
}

export function toSide(row: PartnerRow): Side {
  const week = Array.from({ length: 7 }, (_, i) => {
    const mark = row.week?.[i] ?? "rest";
    return isMark(mark) ? mark : "rest";
  });
  return {
    id: row.user_id,
    me: row.me,
    shown: row.me ? "You" : row.name?.trim() || "Your partner",
    avatar: row.avatar,
    streak: row.streak,
    pct: dayPercent(dayShare(row)),
    calories: Number(row.calories),
    calorieGoal: row.calorie_target,
    protein: Number(row.protein),
    proteinGoal: row.protein_target,
    fat: Number(row.fat),
    fatGoal: row.fat_target,
    week,
    workout: row.session_today ?? row.planned_today,
    trained: row.trained_today,
    liftedKg: Number(row.lifted_kg),
    weights: readWeights(row.weights),
  };
}

/** How full a gauge is, 0 to 100. Empty without a goal to measure against. */
export const fillOf = (value: number, goal: number | null) =>
  goal && goal > 0 ? Math.round(Math.min(Math.max(value / goal, 0), 1) * 100) : 0;

/** The change from the first weigh-in of the 30 days to the last, in kilograms. Null with fewer than two. */
export function weightChange(weights: Side["weights"]): number | null {
  if (weights.length < 2) return null;
  return weights[weights.length - 1].kg - weights[0].kg;
}

/**
 * The weight line for a box `width` by `height`: the smooth line through every weigh-in, and
 * the same line closed along the bottom for the wash under it. Null with fewer than two.
 */
export function weightShape(weights: Side["weights"], width: number, height: number): { line: string; area: string } | null {
  if (weights.length < 2) return null;
  const kgs = weights.map((w) => w.kg);
  const low = Math.min(...kgs);
  const span = Math.max(...kgs) - low;
  const pad = 6;
  const points = weights.map((w, i): [number, number] => [
    (i / (weights.length - 1)) * width,
    // A flat month sits in the middle instead of on the floor.
    span === 0 ? height / 2 : pad + (1 - (w.kg - low) / span) * (height - pad * 2 - 12),
  ]);
  const line = smoothPath(points);
  return { line, area: `${line} L${width} ${height} L0 ${height} Z` };
}

/** Weight lifted, short enough for half a card: tonnes from a thousand kilograms up. */
export function formatLifted(kg: number, unit: Unit): string {
  if (unit === "kg" && kg >= 1000) return `${(kg / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 })} t`;
  return `${Math.round(fromKg(kg, unit)).toLocaleString("en-GB")} ${unit}`;
}

/** What to say for each way the database turns a partner request down. */
export const PARTNER_PROBLEM: Record<string, string> = {
  "has partner": "You already have a partner. End that one first.",
  "partner taken": "That person already has a partner.",
  "own code": "That's your own code. Send it to your partner instead.",
  "too many tries": "Too many wrong codes. Try again in an hour.",
  "too many invites": "That's a lot of invites for one day. Try again tomorrow.",
};
