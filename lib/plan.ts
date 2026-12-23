import type { Json } from "./database.types";
import { addDays, weekDates, weekdayOf, WEEKDAY_LONG } from "./dates";
import type { Workout } from "./day";
import { scheduledFor, type WorkoutMove } from "./schedule";

/** One exercise in a session's own list. Stored as JSON on the session row. */
export type PlanItem = {
  name: string;
  target_sets: number;
  target_reps: number;
  rest_seconds: number;
  bodyweight: boolean;
  /** How many set rows this session shows, once sets have been added or removed. The target stays as planned. */
  rows?: number;
};

export const DEFAULT_REST = 90;
export const REST_OPTIONS = [45, 60, 90, 120, 180];

export const formatRest = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function planFromWorkout(workout: Workout | undefined): PlanItem[] {
  return (workout?.exercises ?? []).map((e) => ({
    name: e.name,
    target_sets: e.target_sets,
    target_reps: e.target_reps,
    rest_seconds: e.rest_seconds ?? DEFAULT_REST,
    bodyweight: e.bodyweight ?? false,
  }));
}

/** Read a stored plan defensively: it's JSON, so trust nothing about its shape. */
export function parsePlan(json: Json | null | undefined): PlanItem[] | null {
  if (!Array.isArray(json)) return null;
  const items: PlanItem[] = [];
  for (const raw of json) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (!name || items.some((i) => i.name === name)) continue;
    const num = (v: Json | undefined, fallback: number) => (typeof v === "number" && v >= 0 ? v : fallback);
    items.push({
      name,
      target_sets: num(raw.target_sets, 3),
      target_reps: num(raw.target_reps, 10),
      rest_seconds: num(raw.rest_seconds, DEFAULT_REST),
      bodyweight: raw.bodyweight === true,
      ...(typeof raw.rows === "number" && raw.rows >= 1 ? { rows: Math.round(raw.rows) } : {}),
    });
  }
  return items;
}

/** Days in the week of `date` with a workout on them. Two workouts on a Monday is still one training day. */
export const plannedDays = (workouts: Workout[], moves: WorkoutMove[], date: string) =>
  weekDates(date).filter((d) => scheduledFor(workouts, moves, d).length > 0).length;

/** The next day after `today` with a workout on it, looking a week ahead. */
export function nextWorkout(
  workouts: Workout[],
  moves: WorkoutMove[],
  today: string,
): { workout: Workout; date: string; inDays: number } | null {
  for (let inDays = 1; inDays <= 7; inDays++) {
    const date = addDays(today, inDays);
    const workout = scheduledFor(workouts, moves, date).find((w) => w.exercises.length > 0);
    if (workout) return { workout, date, inDays };
  }
  return null;
}

/** "tomorrow", "on Friday", or "next Thursday" for a week from now. */
export const whenLabel = (date: string, inDays: number) =>
  inDays === 1 ? "tomorrow" : `${inDays >= 7 ? "next" : "on"} ${WEEKDAY_LONG[weekdayOf(date)]}`;
