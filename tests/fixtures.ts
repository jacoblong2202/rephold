import type { Row } from "@/lib/database.types";
import type { DayInput, DayStatus, Habit, Workout } from "@/lib/day";
import type { Exercise } from "@/lib/exercises";

const USER = "user-1";
const STAMP = "2026-01-01T00:00:00Z";

/** A tiny in-memory stand-in for the browser's localStorage. */
export function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, String(value)),
    removeItem: (key: string) => void items.delete(key),
  };
}

export const exercise = (name: string, over: Partial<Exercise> = {}): Exercise => ({
  name,
  muscle: "chest",
  also: [],
  equipment: "barbell",
  bench: false,
  bodyweight: false,
  timed: false,
  level: 1,
  ...over,
});

export const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  id,
  user_id: USER,
  name: id,
  kind: "habit",
  active: true,
  created_at: STAMP,
  dose: null,
  position: 0,
  start_date: "2026-01-01",
  step: null,
  target: null,
  time_of_day: "any",
  unit: null,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  ...over,
});

export const habitLog = (habit_id: string, date: string, amount: number | null = null): Row<"habit_logs"> => ({
  id: `${habit_id}-${date}`,
  user_id: USER,
  habit_id,
  date,
  amount,
  created_at: STAMP,
});

export const meal = (date: string, grams: number, over: Partial<Row<"protein_logs">> = {}): Row<"protein_logs"> => ({
  id: `meal-${date}-${grams}`,
  user_id: USER,
  date,
  grams,
  calories: null,
  carbs_g: null,
  fat_g: null,
  facts: null,
  label: null,
  thumb: null,
  created_at: STAMP,
  ...over,
});

export const workout = (id: string, weekdays: number[]): Workout => ({
  id,
  user_id: USER,
  name: id,
  position: 0,
  weekdays,
  created_at: STAMP,
  exercises: [],
});

export const session = (date: string, finished: boolean, id = `session-${date}`): Row<"workout_sessions"> => ({
  id,
  user_id: USER,
  date,
  plan: null,
  started_at: `${date}T09:00:00Z`,
  completed_at: finished ? `${date}T10:00:00Z` : null,
  workout_id: null,
  workout_name: "Push",
});

export const move = (workout_id: string, from_date: string, to_date: string | null): Row<"workout_moves"> => ({
  id: `move-${workout_id}-${from_date}`,
  user_id: USER,
  workout_id,
  from_date,
  to_date,
  created_at: STAMP,
});

export const dayInput = (over: Partial<DayInput> = {}): DayInput => ({
  profile: { protein_target_g: 100, first_day: null },
  workouts: [],
  moves: [],
  habits: [],
  proteinLogs: [],
  habitLogs: [],
  sessions: [],
  ...over,
});

export const status = (date: string, kind: "complete" | "frozen" | "missed" = "complete"): DayStatus => ({
  user_id: USER,
  date,
  complete: kind === "complete",
  freeze_used: kind === "frozen",
  ate_well: null,
});
