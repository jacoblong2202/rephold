import type { Row } from "./database.types";
import { addDays, weekdayOf } from "./dates";

/**
 * Which workouts are planned for a day: the weekly plan, less anything moved or
 * skipped, plus anything moved onto the day. The `recompute_day` SQL function
 * applies the same rule.
 */
export type WorkoutMove = Row<"workout_moves">;
type Planned = { id: string; weekdays: number[] };

const isMovedFrom = (moves: WorkoutMove[], workoutId: string, date: string) =>
  moves.some((m) => m.workout_id === workoutId && m.from_date === date);

export function scheduledFor<W extends Planned>(workouts: W[], moves: WorkoutMove[], date: string): W[] {
  const dow = weekdayOf(date);
  const arriving = new Set(moves.filter((m) => m.to_date === date).map((m) => m.workout_id));
  return workouts.filter((w) => arriving.has(w.id) || (w.weekdays.includes(dow) && !isMovedFrom(moves, w.id, date)));
}

/**
 * The day in the weekly plan that a workout on `date` came from: an earlier day when
 * it was moved here, else the day itself. A second move then updates the first.
 */
export const originOf = (moves: WorkoutMove[], workoutId: string, date: string) =>
  moves.find((m) => m.workout_id === workoutId && m.to_date === date)?.from_date ?? date;

/** The days a workout can be moved to: the six after today, and today itself, leaving out where it is now. */
export const moveChoices = (today: string, date: string) =>
  Array.from({ length: 7 }, (_, i) => addDays(today, i)).filter((d) => d !== date);
