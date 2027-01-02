import type { Row } from "./database.types";
import { addDays, weekStart } from "./dates";
import { scheduledFor, type WorkoutMove } from "./schedule";

export type Workout = Row<"workouts"> & { exercises: Row<"workout_exercises">[] };
export type DayStatus = Row<"day_status">;

export type DayInput = {
  profile: Pick<Row<"profiles">, "protein_target_g">;
  workouts: Workout[];
  /** Planned workouts moved to another day, or skipped. */
  moves: WorkoutMove[];
  proteinLogs: Row<"protein_logs">[];
  sessions: Row<"workout_sessions">[];
  /** Finished runs. Only the day each is on matters here. */
  runs?: { date: string }[];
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
  /** 0–1 across the planned workout and protein, each carrying the same weight. */
  progress: number;
  /** A run was finished or logged on this day. */
  ran: boolean;
  /** The day counts towards the streak: a workout or run finished, or any food logged. */
  complete: boolean;
  /** Everything planned for the day is done. */
  full: boolean;
};

/** Rest days a person can spend on a streak in one Monday–Sunday week. */
export const FREEZES_A_WEEK = 2;

/** A day's progress as a whole percentage, rounded down. */
export const dayPercent = (progress: number) => Math.floor(progress * 100 + 1e-6);

/**
 * The single rule for whether a day counts, mirrored by the `recompute_day` SQL function:
 * a workout or a run was finished, or any food was logged. Showing up is enough, so a streak is easy
 * to start and to keep. The ring is separate: it fills with the planned workout and protein
 * against its target, and training is left out of it on a rest day.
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

  const parts = (restDay ? 0 : 1) + 1;
  const done = (restDay ? 0 : trained ? 1 : 0) + Math.min(proteinTotal / Math.max(proteinTarget, 1), 1);
  const share = done / parts;

  const full = (trained || restDay) && proteinHit;
  const ran = (input.runs ?? []).some((r) => r.date === date);
  const complete = trained || ran || eaten.length > 0;

  return {
    date,
    scheduled,
    restDay,
    session,
    trained,
    ran,
    proteinTotal,
    proteinTarget,
    proteinHit,
    calories,
    carbs,
    fat,
    progress: full ? 1 : Math.min(share, 0.99),
    complete,
    full,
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
