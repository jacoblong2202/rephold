import type { Row } from "./database.types";
import { addDays, weekDates, weekStart, weekdayOf } from "./dates";

type Habit = Row<"habits">;
type Log = Pick<Row<"habit_logs">, "habit_id" | "date" | "amount">;

/** How far back ticks are loaded, which is as far as a streak can be counted. */
export const HISTORY_WEEKS = 26;

/** The earliest day ticks are loaded for: the Monday `HISTORY_WEEKS` weeks back. */
export const historyFloor = (today: string) => addDays(weekStart(today), -7 * (HISTORY_WEEKS - 1));

/** One of the habit's chosen days, on or after the day it was added. Ignores pausing. */
export const scheduledOn = (habit: Habit, date: string) =>
  habit.start_date <= date && habit.weekdays.includes(weekdayOf(date));

/**
 * Whether the habit counts towards a day. The `recompute_day` SQL function applies
 * the same three tests, so the app and the database always agree on a day.
 */
export const dueOn = (habit: Habit, date: string) => habit.active && scheduledOn(habit, date);

/** A habit that counts towards a number (water, steps) rather than a single tick. */
export const isCounted = (habit: Habit): habit is Habit & { target: number } => habit.target !== null;

/**
 * Whether a log makes its day done. A plain tick always does. A counted habit needs the
 * amount to reach the target; a log with no amount is a tick from before it was counted.
 * The `recompute_day` SQL function applies the same test.
 */
export const logDone = (habit: Habit, log: Pick<Log, "amount">) =>
  habit.target === null || log.amount === null || log.amount >= habit.target;

/** How much of a counted habit is logged for a day. */
export function amountOn(habit: Habit, logs: Log[], date: string): number {
  const log = logs.find((l) => l.habit_id === habit.id && l.date === date);
  return log ? (log.amount ?? habit.target ?? 0) : 0;
}

/** Thousands separated, so 10000 steps reads as 10,000. */
export const formatAmount = (n: number) => n.toLocaleString("en-GB");

/** The days a habit was done. */
export function tickedDates(habit: Habit, logs: Log[]): Set<string> {
  const dates = new Set<string>();
  for (const log of logs) if (log.habit_id === habit.id && logDone(habit, log)) dates.add(log.date);
  return dates;
}

/** Every habit's done days, read in one pass. */
export function tickedByHabit(habits: Habit[], logs: Log[]): Map<string, Set<string>> {
  const byId = new Map(habits.map((h) => [h.id, h]));
  const map = new Map<string, Set<string>>();
  for (const log of logs) {
    const habit = byId.get(log.habit_id);
    if (!habit || !logDone(habit, log)) continue;
    const dates = map.get(log.habit_id);
    if (dates) dates.add(log.date);
    else map.set(log.habit_id, new Set([log.date]));
  }
  return map;
}

/**
 * done: ticked. open: one of its days, not ticked (never called "missed").
 * off: not one of its days. ahead: one of its days that hasn't come yet.
 */
export type CellState = "done" | "open" | "off" | "ahead";
export type Cell = { date: string; state: CellState; today: boolean };

function cell(habit: Habit, ticked: Set<string>, date: string, today: string): Cell {
  const state: CellState = ticked.has(date)
    ? "done"
    : !scheduledOn(habit, date)
      ? "off"
      : date > today
        ? "ahead"
        : "open";
  return { date, state, today: date === today };
}

/** Monday to Sunday of the week `today` is in. */
export const weekCells = (habit: Habit, ticked: Set<string>, today: string): Cell[] =>
  weekDates(today).map((date) => cell(habit, ticked, date, today));

/** The last `weeks` weeks as columns of Monday-to-Sunday cells, ending with this week. */
export function historyGrid(habit: Habit, ticked: Set<string>, today: string, weeks: number): Cell[][] {
  const thisWeek = weekDates(today);
  return Array.from({ length: weeks }, (_, i) => {
    const back = (weeks - 1 - i) * 7;
    return thisWeek.map((date) => cell(habit, ticked, addDays(date, -back), today));
  });
}

/**
 * Ticked days in the unbroken run that ends today, or yesterday while today is
 * still open. Days that aren't the habit's days are skipped rather than breaking it.
 * `more` is true when the run reaches the edge of the loaded history.
 */
export function habitStreak(
  habit: Habit,
  ticked: Set<string>,
  today: string,
  floor: string,
): { days: number; more: boolean } {
  let cursor = ticked.has(today) ? today : addDays(today, -1);
  let days = 0;
  while (cursor >= floor && cursor >= habit.start_date) {
    if (ticked.has(cursor)) days += 1;
    else if (scheduledOn(habit, cursor)) return { days, more: false };
    cursor = addDays(cursor, -1);
  }
  return { days, more: days > 0 && cursor < floor && floor > habit.start_date };
}

/** The longest run of ticked days within the loaded history. */
export function bestStreak(habit: Habit, ticked: Set<string>, today: string, floor: string): number {
  let best = 0;
  let run = 0;
  for (let date = habit.start_date > floor ? habit.start_date : floor; date <= today; date = addDays(date, 1)) {
    if (ticked.has(date)) run += 1;
    else if (scheduledOn(habit, date) && date !== today) run = 0;
    if (run > best) best = run;
  }
  return best;
}

/** How many of the habit's days this calendar month, up to today, were ticked. */
export function monthCount(habit: Habit, ticked: Set<string>, today: string): { done: number; due: number } {
  let done = 0;
  let due = 0;
  for (let date = `${today.slice(0, 8)}01`; date <= today; date = addDays(date, 1)) {
    const on = ticked.has(date);
    if (on) done += 1;
    if (on || scheduledOn(habit, date)) due += 1;
  }
  return { done, due };
}

export type WeekDay = { date: string; due: number; done: number; ahead: boolean; today: boolean };

/** This week across every habit that isn't paused: ticks made out of ticks due so far. */
export function weekSummary(
  habits: Habit[],
  ticked: Map<string, Set<string>>,
  today: string,
): { done: number; due: number; days: WeekDay[] } {
  const active = habits.filter((h) => h.active);
  const days = weekDates(today).map((date): WeekDay => {
    let due = 0;
    let done = 0;
    for (const habit of active) {
      const on = ticked.get(habit.id)?.has(date) ?? false;
      if (on) done += 1;
      if (on || scheduledOn(habit, date)) due += 1;
    }
    return { date, due, done, ahead: date > today, today: date === today };
  });
  const sofar = days.filter((d) => !d.ahead);
  return {
    done: sofar.reduce((sum, d) => sum + d.done, 0),
    due: sofar.reduce((sum, d) => sum + d.due, 0),
    days,
  };
}
