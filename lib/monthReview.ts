import type { DayStatus, Habit } from "./day";
import { addDays, fromISO, toISO } from "./dates";
import { tickedByHabit } from "./habits";
import {
  dietOverview,
  habitOverview,
  percentOf,
  trainingOverview,
  weightOverview,
  type FoodDay,
  type Period,
} from "./overview";
import type { ProgressSession, RecordEvent } from "./progress";
import type { VolumeOf } from "./session";
import type { WeighIn } from "./weight";

const SEEN_KEY = "rephold.review.seen";
/** Asks the month's review to open, from anywhere in the app. */
export const REVIEW_ASKED = "rephold:month-review";
/** Someone who misses the last day still gets the review for this many days into the next month. */
const GRACE_DAYS = 3;

const monthName = new Intl.DateTimeFormat("en-GB", { month: "long" });

/** The last day of the month a date falls in. */
export function monthEnd(iso: string): string {
  const d = fromISO(iso);
  return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

/**
 * The month whose review is due, as "2026-12", or null. It is due on the last day of the
 * month, and for a few days after for anyone who didn't open the app that day.
 */
export function reviewDue(today: string): string | null {
  if (today === monthEnd(today)) return today.slice(0, 7);
  if (fromISO(today).getDate() <= GRACE_DAYS) return addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  return null;
}

/** The month a review asked for by hand covers: the one just ended in its first days, else this one so far. */
export const reviewNow = (today: string) => reviewDue(today) ?? today.slice(0, 7);

export function reviewSeen(month: string): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === month;
  } catch {
    return true; // Nowhere to remember it: better never shown than shown on every visit.
  }
}

export function markReviewSeen(month: string) {
  try {
    localStorage.setItem(SEEN_KEY, month);
  } catch {}
}

/** A calendar month as a range, stopping at today when the month isn't over. */
export function monthPeriod(month: string, today: string): Period {
  const from = `${month}-01`;
  const end = monthEnd(from);
  const to = end < today ? end : today;
  return {
    span: "month",
    from,
    to,
    days: fromISO(to).getDate(),
    phrase: `in ${monthName.format(fromISO(from))}`,
    each: "day",
    buckets: [],
  };
}

export type MonthReview = {
  month: string;
  name: string;
  /** The month after, for what to carry into it. */
  next: string;
  /** False when it is looked at before the month has ended. */
  over: boolean;
  days: number;
  counted: number;
  workouts: number;
  sets: number;
  volumeKg: number;
  records: RecordEvent[];
  food: { days: number; calories: number | null; protein: number | null; proteinHit: number; caloriesHit: number } | null;
  weightChangeKg: number | null;
  habitsPercent: number | null;
};

export function buildReview(input: {
  month: string;
  today: string;
  days: DayStatus[];
  sessions: ProgressSession[];
  records: RecordEvent[];
  volumeOf: VolumeOf;
  food: FoodDay[] | null;
  goals: { calories: number | null; protein: number };
  weighIns: WeighIn[];
  habits: Habit[];
  habitLogs: Parameters<typeof tickedByHabit>[1];
}): MonthReview {
  const period = monthPeriod(input.month, input.today);
  const training = trainingOverview(input.sessions, input.records, input.volumeOf, period);
  const diet = input.food ? dietOverview(input.food, period, input.goals) : null;
  const habits = habitOverview(input.habits, tickedByHabit(input.habits, input.habitLogs), period, input.today);
  const from = fromISO(period.from);
  return {
    month: input.month,
    name: monthName.format(from),
    next: monthName.format(new Date(from.getFullYear(), from.getMonth() + 1, 1)),
    over: monthEnd(period.from) <= input.today,
    days: period.days,
    counted: input.days.filter((d) => d.date >= period.from && d.date <= period.to && (d.complete || d.freeze_used)).length,
    workouts: training.workouts,
    sets: training.sets,
    volumeKg: training.volumeKg,
    records: input.records.filter((r) => r.date >= period.from && r.date <= period.to),
    food:
      diet && diet.loggedDays > 0
        ? {
            days: diet.loggedDays,
            calories: diet.calories.average,
            protein: diet.protein.average,
            proteinHit: diet.protein.hit,
            caloriesHit: diet.calories.hit,
          }
        : null,
    weightChangeKg: weightOverview(input.weighIns, period).changeKg,
    habitsPercent: habits.due > 0 ? percentOf(habits) : null,
  };
}
