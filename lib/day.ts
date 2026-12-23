import type { Row } from "./database.types";
import { addDays, weekStart } from "./dates";
import { dueOn, logDone } from "./habits";
import { scheduledFor, type WorkoutMove } from "./schedule";

export type Workout = Row<"workouts"> & { exercises: Row<"workout_exercises">[] };
export type Habit = Row<"habits">;
export type DayStatus = Row<"day_status">;

export type DayInput = {
  profile: Pick<Row<"profiles">, "protein_target_g" | "first_day">;
  workouts: Workout[];
  /** Planned workouts moved to another day, or skipped. */
  moves: WorkoutMove[];
  habits: Habit[];
  proteinLogs: Row<"protein_logs">[];
  habitLogs: Row<"habit_logs">[];
  sessions: Row<"workout_sessions">[];
};

export type DayInfo = {
  date: string;
  /** Workouts planned for this day, with any moves applied. Empty means a rest day. */
  scheduled: Workout[];
  restDay: boolean;
  session: Row<"workout_sessions"> | null;
  trained: boolean;
  proteinTotal: number;
  proteinTarget: number;
  proteinHit: boolean;
  /** From meals logged with full macros. Protein-only entries add nothing here. */
  calories: number;
  carbs: number;
  fat: number;
  /** The habits due on this day: not paused, one of their chosen days, already added. */
  activeHabits: Habit[];
  /** Due habits that are done: ticked, or counted up to their target. */
  tickedHabitIds: Set<string>;
  /** What is logged so far for each counted habit. */
  amounts: Map<string, number>;
  habitsDone: number;
  /** 0–1 across training, food and habits, each carrying the same weight. */
  progress: number;
  /** The day counts towards the streak: at `DAY_COUNTS_AT` or over, or one thing logged on the first day. */
  complete: boolean;
  /** Everything planned for the day is done. */
  full: boolean;
  /** The day setup was finished, which counts with one thing logged. */
  firstDay: boolean;
};

/** How much of a day has to be done for it to count. */
export const DAY_COUNTS_AT = 0.8;
/** Rest days a person can spend on a streak in one Monday–Sunday week. */
export const FREEZES_A_WEEK = 2;

/** A day's progress as a whole percentage. Rounded down, so 80% on screen always counts. */
export const dayPercent = (progress: number) => Math.floor(progress * 100 + 1e-6);

/**
 * The single rule for whether a day counts, mirrored by the `recompute_day` SQL function:
 * the average of training, food (protein against its target) and habits reaches 80%.
 * Training is left out on a rest day, and habits on a day with none due. The day setup
 * was finished counts with one thing logged.
 */
export function computeDay(input: DayInput, date: string): DayInfo {
  const scheduled = scheduledFor(input.workouts, input.moves, date);
  const restDay = scheduled.length === 0;

  const todays = input.sessions.filter((s) => s.date === date);
  const finished = todays.find((s) => s.completed_at);
  const session = finished ?? todays[0] ?? null;
  const trained = Boolean(finished);

  const eaten = input.proteinLogs.filter((l) => l.date === date);
  const proteinTotal = eaten.reduce((sum, l) => sum + l.grams, 0);
  const calories = eaten.reduce((sum, l) => sum + (l.calories ?? 0), 0);
  const carbs = eaten.reduce((sum, l) => sum + (l.carbs_g ?? 0), 0);
  const fat = eaten.reduce((sum, l) => sum + (l.fat_g ?? 0), 0);
  const proteinTarget = input.profile.protein_target_g;
  const proteinHit = proteinTotal >= proteinTarget;

  const activeHabits = input.habits.filter((h) => dueOn(h, date));
  const byId = new Map(input.habits.map((h) => [h.id, h]));
  const tickedHabitIds = new Set<string>();
  const amounts = new Map<string, number>();
  for (const log of input.habitLogs) {
    if (log.date !== date) continue;
    const habit = byId.get(log.habit_id);
    if (!habit) continue;
    if (logDone(habit, log)) tickedHabitIds.add(habit.id);
    if (habit.target !== null) amounts.set(habit.id, log.amount ?? habit.target);
  }
  const habitsDone = activeHabits.filter((h) => tickedHabitIds.has(h.id)).length;

  // A counted habit part of the way there moves the ring by that part.
  const habitProgress = activeHabits.reduce((sum, h) => {
    if (tickedHabitIds.has(h.id)) return sum + 1;
    return h.target === null ? sum : sum + Math.min((amounts.get(h.id) ?? 0) / h.target, 1);
  }, 0);

  const parts = (restDay ? 0 : 1) + 1 + (activeHabits.length > 0 ? 1 : 0);
  const done =
    (restDay ? 0 : trained ? 1 : 0) +
    Math.min(proteinTotal / Math.max(proteinTarget, 1), 1) +
    (activeHabits.length > 0 ? habitProgress / activeHabits.length : 0);
  const share = done / parts;

  const full = (trained || restDay) && proteinHit && habitsDone === activeHabits.length;
  const firstDay = input.profile.first_day === date;
  const started = trained || eaten.length > 0 || habitProgress > 0;
  const complete = (firstDay && started) || share >= DAY_COUNTS_AT - 1e-9;

  return {
    date,
    scheduled,
    restDay,
    session,
    trained,
    proteinTotal,
    proteinTarget,
    proteinHit,
    calories,
    carbs,
    fat,
    activeHabits,
    tickedHabitIds,
    amounts,
    habitsDone,
    progress: full ? 1 : Math.min(share, 0.99),
    complete,
    full,
    firstDay,
  };
}

/**
 * Completed days in the unbroken run ending today (or yesterday while today
 * is still in progress). A frozen day bridges the run without adding to it.
 */
export function computeStreak(days: DayStatus[], today: string): number {
  const held = heldMap(days);
  return runEndingAt(held, held.has(today) ? today : addDays(today, -1));
}

/** Completed days in the unbroken run that ends exactly on `date` (0 if that day isn't held). */
export function streakEndingAt(days: DayStatus[], date: string): number {
  return runEndingAt(heldMap(days), date);
}

function heldMap(days: DayStatus[]): Map<string, boolean> {
  const held = new Map<string, boolean>();
  for (const d of days) if (d.complete || d.freeze_used) held.set(d.date, d.complete);
  return held;
}

function runEndingAt(held: Map<string, boolean>, date: string): number {
  let cursor = date;
  let count = 0;
  while (held.has(cursor)) {
    if (held.get(cursor)) count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

/** Freezes still free in this Monday–Sunday week. */
export function freezesLeft(days: DayStatus[], date: string): number {
  const start = weekStart(date);
  const end = addDays(start, 6);
  return Math.max(0, FREEZES_A_WEEK - days.filter((d) => d.freeze_used && d.date >= start && d.date <= end).length);
}

/**
 * The missed days right before today that freezes can still cover, and the streak that
 * would be kept. Null when nothing was missed, the gap is too long, or the week's
 * freezes are spent.
 */
export function freezeOffer(days: DayStatus[], today: string): { dates: string[]; streak: number } | null {
  const held = heldMap(days);
  const dates: string[] = [];
  let cursor = addDays(today, -1);
  while (!held.has(cursor) && dates.length <= FREEZES_A_WEEK) {
    dates.unshift(cursor);
    cursor = addDays(cursor, -1);
  }
  if (dates.length === 0 || dates.length > FREEZES_A_WEEK) return null;
  const streak = runEndingAt(held, cursor);
  if (streak === 0) return null;
  const affordable = dates.every((date) => {
    const week = weekStart(date);
    return dates.filter((d) => weekStart(d) === week).length <= freezesLeft(days, date);
  });
  return affordable ? { dates, streak } : null;
}
