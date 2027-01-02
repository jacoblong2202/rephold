"use client";

import { Check, ChevronDown, Pencil, Play } from "@/components/ui/icons";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Sparkline } from "@/components/ui/Sparkline";
import { cn } from "@/lib/cn";
import type { Row } from "@/lib/database.types";
import {
  addDays,
  formatDayMonth,
  formatShort,
  formatTime,
  weekDates,
  weekdayOf,
  WEEKDAY_LETTER,
  WEEKDAY_LONG,
} from "@/lib/dates";
import type { Workout } from "@/lib/day";
import { haptic } from "@/lib/haptics";
import { nextWorkout, plannedDays, whenLabel } from "@/lib/plan";
import { estimateMinutes } from "@/lib/planBuilder";
import { scheduledFor, type WorkoutMove } from "@/lib/schedule";
import type { RecentBest } from "@/lib/progress";
import type { VolumeOf } from "@/lib/session";
import { useStore } from "@/lib/store";
import { formatNumber, formatWeight, fromKg, type Unit } from "@/lib/units";

type Session = Row<"workout_sessions">;
type LoggedSet = { exercise_name: string; reps: number; weight_kg: number };
export type LastTime = {
  date: string;
  sets: LoggedSet[];
};

const PREVIEW = 5;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "25 sets · 6,405 kg". Volume is left off when nothing carried weight. */
function setsLine(last: LastTime, unit: Unit, volumeOf: VolumeOf) {
  const volume = volumeOf(last.sets, last.date);
  return `${plural(last.sets.length, "set")}${
    volume > 0 ? ` · ${Math.round(fromKg(volume, unit)).toLocaleString("en-GB")} ${unit}` : ""
  }`;
}

/** What one exercise did last time, short enough for a row: "50 kg × 8, 8, 7". */
function lastLine(sets: LoggedSet[], unit: Unit, timed: boolean): string | null {
  if (sets.length === 0) return null;
  const reps = (list: LoggedSet[]) => list.map((s) => (timed ? `${s.reps} s` : s.reps)).join(", ");
  const top = Math.max(...sets.map((s) => Number(s.weight_kg)));
  if (top === 0) return reps(sets);
  const atTop = sets.filter((s) => Number(s.weight_kg) === top);
  // Mixed weights would not fit a row, so the heaviest sets stand for the exercise.
  return `${formatWeight(top, unit)} × ${reps(atTop)}`;
}

// ── the week ────────────────────────────────────────────────────────────

/**
 * The week as seven days to tap, drawn straight on the page. Each shows whether a workout
 * is done, planned or the day is rest; the one picked decides what is shown below.
 */
export function WeekStrip({
  workouts,
  moves,
  sessions,
  today,
  selected,
  onSelect,
}: {
  workouts: Workout[];
  moves: WorkoutMove[];
  sessions: Session[];
  today: string;
  selected: string;
  onSelect: (date: string) => void;
}) {
  const dates = weekDates(today);
  const finished = sessions.filter((s) => s.completed_at && dates.includes(s.date));
  const planned = plannedDays(workouts, moves, today);

  return (
    <section
      className="pt-2.5"
      aria-label={`This week: ${finished.length} ${planned > 0 ? `of ${planned} done` : finished.length === 1 ? "workout" : "workouts"}`}
    >
      <div className="flex justify-between px-0.5" role="radiogroup" aria-label="Pick a day">
        {dates.map((date, i) => {
          const d = weekdayOf(date);
          const done = finished.filter((s) => s.date === date);
          const scheduled = scheduledFor(workouts, moves, date);
          const isToday = date === today;
          const picked = date === selected;
          const state = done.length > 0 ? "done" : scheduled.length > 0 ? "planned" : "rest";
          const names =
            done.length > 0
              ? done.map((s) => s.workout_name).join(" and ")
              : scheduled.map((w) => w.name).join(" or ");
          const description =
            state === "done" ? `${names}, done` : state === "planned" ? `${names}, planned` : "rest day";
          return (
            <button
              key={date}
              type="button"
              role="radio"
              aria-checked={picked}
              aria-label={`${WEEKDAY_LONG[d]}${isToday ? ", today" : ""}: ${description}`}
              onClick={() => {
                if (!picked) haptic("selection");
                onSelect(date);
              }}
              className="pressable fade-in flex min-h-14 w-10 flex-col items-center gap-2 rounded-[14px]"
              style={{ animationDelay: `${i * 35}ms` }}
            >
              <span
                className={cn(
                  "text-caption font-semibold leading-4 transition-colors duration-200",
                  picked ? "text-white" : isToday ? "text-accent" : "text-[#94969e]",
                )}
                aria-hidden="true"
              >
                {WEEKDAY_LETTER[d]}
              </span>
              <span
                className={cn(
                  "grid size-8 place-items-center rounded-full transition-[background-color,box-shadow] duration-200",
                  state === "done" && "bg-accent",
                  state === "done" && picked && "shadow-[0_0_0_2px_var(--color-base),0_0_0_4px_var(--color-cta)]",
                  state !== "done" && picked && "bg-white/[0.12] shadow-[inset_0_0_0_2px_var(--color-cta)]",
                  state === "planned" && !picked && "shadow-[inset_0_0_0_2px_rgb(255_255_255/0.2)]",
                )}
                aria-hidden="true"
              >
                {state === "done" ? (
                  <Check className="size-4 text-on-hue" strokeWidth={3} />
                ) : state === "rest" ? (
                  <span className="size-[5px] rounded-full bg-[#6d6f78]" />
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ── the picked day ──────────────────────────────────────────────────────

/** How far an exercise has moved across the workouts drawn in its line: "+5 kg", "−1 rep", or level. */
function trendLabel(trend: RecentBest, unit: Unit, timed: boolean): { text: string; up: boolean } {
  const change = trend.values[trend.values.length - 1] - trend.values[0];
  // Weights round to the nearest half in the shown unit; reps and seconds are whole already.
  const amount = trend.weighted ? Math.round(fromKg(Math.abs(change), unit) * 2) / 2 : Math.abs(change);
  if (amount === 0) return { text: "Level", up: false };
  const what = trend.weighted ? unit : timed ? "s" : amount === 1 ? "rep" : "reps";
  return { text: `${change > 0 ? "+" : "−"}${formatNumber(amount)} ${what}`, up: change > 0 };
}

/**
 * A workout's exercises, cut to a preview until opened. Each shows what it did last time and,
 * once it has been done twice, a line of where its best set has been heading.
 */
function ExerciseList({
  workout,
  last,
  trends,
  unit,
  isTimed,
}: {
  workout: Workout;
  last: LastTime | undefined;
  trends: Map<string, RecentBest>;
  unit: Unit;
  isTimed: (name: string) => boolean;
}) {
  const [all, setAll] = useState(false);
  const more = workout.exercises.length - PREVIEW;
  const shown = all ? workout.exercises : workout.exercises.slice(0, PREVIEW);
  const drawn = (name: string) => {
    const trend = trends.get(name);
    return trend && trend.values.length > 1 ? trend : null;
  };
  const longest = Math.max(0, ...workout.exercises.map((e) => drawn(e.name)?.values.length ?? 0));
  return (
    <section className="pane !pb-1" aria-label="Exercises">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="eyebrow">Exercises</h2>
        {longest > 1 ? <p className="text-caption text-ink-2">last {longest} workouts</p> : null}
      </div>
      <ol className="pt-1">
        {shown.map((e, i) => {
          const timed = isTimed(e.name);
          const before = last ? lastLine(last.sets.filter((s) => s.exercise_name === e.name), unit, timed) : null;
          const target = `${e.target_sets} × ${e.target_reps}${timed ? " s" : ""}`;
          const trend = drawn(e.name);
          const moved = trend ? trendLabel(trend, unit, timed) : null;
          return (
            <li
              key={e.id}
              className={cn("row-in flex min-h-[60px] items-center gap-3 py-2", i > 0 && "border-t border-line")}
              style={{ animationDelay: `${Math.min(i, PREVIEW) * 40 + 160}ms` }}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-semibold">{e.name}</span>
                {trend ? (
                  <span className="num block truncate text-caption font-medium text-ink-3">
                    {target}
                    {before ? ` · last ${before}` : ""}
                  </span>
                ) : before ? (
                  <span className="num block truncate text-caption font-medium text-ink-3">Last time {before}</span>
                ) : null}
              </span>
              {trend && moved ? (
                <>
                  <Sparkline
                    values={trend.values}
                    width={64}
                    height={26}
                    color={moved.up ? "#ffc7b6" : "rgb(245 245 242 / 0.56)"}
                    dot={moved.up ? "#ffc7b6" : "rgb(245 245 242 / 0.74)"}
                  />
                  <span
                    className={cn(
                      "w-[62px] shrink-0 text-right text-caption font-semibold",
                      moved.up ? "text-[#ffc7b6]" : "text-ink-2",
                    )}
                  >
                    {moved.text}
                  </span>
                </>
              ) : (
                <span className="num shrink-0 text-[1.1875rem] text-[#ffc7b6]">{target}</span>
              )}
            </li>
          );
        })}
      </ol>
      {more > 0 ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="pressable flex min-h-[52px] w-full items-center justify-between border-t border-line text-callout font-medium text-ink-2"
        >
          {all ? "Show fewer" : `${more} more`}
          <ChevronDown
            className={cn("size-[19px] transition-transform duration-300 ease-out-quint", all && "rotate-180")}
            strokeWidth={1.9}
            aria-hidden="true"
          />
        </button>
      ) : null}
    </section>
  );
}

/** The big name in the middle of the page. Long names step down a size so they stay on one or two lines. */
function HeroName({ children }: { children: string }) {
  const n = children.length;
  return (
    <h2
      className={cn(
        "hero-in mt-0.5 line-clamp-2 max-w-full text-center font-bold [overflow-wrap:anywhere]",
        n <= 7
          ? "text-[4.5rem] leading-[5rem] tracking-[-0.05em]"
          : n <= 11
            ? "text-[3.5rem] leading-[4rem] tracking-[-0.045em]"
            : n <= 18
              ? "text-[2.5rem] leading-[3rem] tracking-[-0.04em]"
              : "text-[2rem] leading-[2.5rem] tracking-[-0.035em]",
      )}
    >
      {children}
    </h2>
  );
}

function HeroStat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="num text-[1.875rem] leading-[34px]">{value}</span>
      <span className="text-caption leading-[18px] text-[#a9abb5]">{label}</span>
    </div>
  );
}

/**
 * The workout for the day picked in the week strip, set large in the middle of the page.
 * Today leads with the one button that matters: continue, start, or view what was done.
 * Other days show the plan and let it be done today.
 */
export function DayCard({
  date,
  workouts,
  moves,
  sessions,
  today,
  lastTimes,
  trends,
  unit,
  isTimed,
  starting,
  onStart,
  onMove,
  onPutBack,
}: {
  date: string;
  workouts: Workout[];
  moves: WorkoutMove[];
  sessions: Session[];
  today: string;
  lastTimes: Map<string, LastTime>;
  /** Each exercise's best over its last few workouts, for the line beside it. */
  trends: Map<string, RecentBest>;
  unit: Unit;
  isTimed: (name: string) => boolean;
  /** The workout a session is being opened for, if any. */
  starting: string | null;
  /** Starts a workout now. `planned` is the later day it was planned for, when it is done early. */
  onStart: (workout: Workout, planned?: string) => void;
  /** Opens the choice of days for this day's workout. */
  onMove: (workout: Workout) => void;
  /** Returns a moved or skipped workout to the day the plan has it on. */
  onPutBack: (workout: Workout, date: string) => void;
}) {
  const { volumeOf } = useStore();
  const dow = weekdayOf(date);
  const isToday = date === today;
  const dayName = WEEKDAY_LONG[dow];
  const onDay = sessions.filter((s) => s.date === date);
  // A workout can only be running today, whichever day is on show.
  const open = sessions.find((s) => s.date === today && !s.completed_at);
  const finished = onDay.filter((s) => s.completed_at);
  const doneIds = new Set(finished.map((s) => s.workout_id));
  const scheduled = scheduledFor(workouts, moves, date).filter((w) => w.exercises.length > 0);
  const due = scheduled.find((w) => !doneIds.has(w.id));
  const others = scheduled.filter((w) => w.id !== due?.id && !doneIds.has(w.id));
  const next = nextWorkout(workouts, moves, today);
  // Workouts the plan has on this day that went elsewhere. Days gone by are left as they were.
  const away = moves.flatMap((move) => {
    const workout = workouts.find((w) => w.id === move.workout_id);
    return workout && move.from_date === date && date >= today ? [{ move, workout }] : [];
  });
  const label = isToday
    ? "Today"
    : date === addDays(today, 1)
      ? "Tomorrow"
      : date === addDays(today, -1)
        ? "Yesterday"
        : `${dayName} · ${formatDayMonth(date)}`;
  const eyebrow = <p className="text-callout font-medium leading-5 text-accent">{label}</p>;
  const upNext = next ? `Next up: ${next.workout.name}, ${whenLabel(next.date, next.inDays)}.` : null;
  // Keyed by the day, so picking another one plays the arrival again.
  const hero = "flex flex-col items-center pt-6";

  if (isToday && open) {
    return (
      <section key={date} className={hero} aria-label="Today's workout">
        {eyebrow}
        <HeroName>{open.workout_name}</HeroName>
        <p className="pt-2 text-callout text-ink-2">In progress · started at {formatTime(open.started_at)}</p>
        <Button variant="primary" size="lg" className="mt-[26px] w-full" href={`/training/session?id=${open.id}`}>
          <Play className="size-[17px] fill-current" aria-hidden="true" />
          Continue workout
        </Button>
      </section>
    );
  }

  // Done wins over planned for a day that has gone by; today still offers what is left.
  if (finished.length > 0 && !(isToday && due)) {
    return (
      <section key={date} className={hero} aria-label={`${dayName}'s workout`}>
        {eyebrow}
        {finished.map((session) => {
          const last = session.workout_id ? lastTimes.get(session.workout_id) : undefined;
          return (
            <div key={session.id} className="flex w-full flex-col items-center">
              <HeroName>{session.workout_name}</HeroName>
              <p className="flex items-center gap-2 pt-2 text-callout text-ink-2">
                <span className="pop-in grid size-6 place-items-center rounded-full bg-accent text-on-hue">
                  <Check className="size-3.5" strokeWidth={3.5} aria-hidden="true" />
                </span>
                <span className="num font-medium">
                  Done{last?.date === date ? ` · ${setsLine(last, unit, volumeOf)}` : ""}
                </span>
              </p>
              <Button className="mt-5 w-full" href={`/training/session?id=${session.id}`}>
                View workout
              </Button>
            </div>
          );
        })}
        {isToday && upNext ? <p className="pt-4 text-center text-callout text-ink-2">{upNext}</p> : null}
      </section>
    );
  }

  if (due) {
    const sets = due.exercises.reduce((n, e) => n + e.target_sets, 0);
    const last = lastTimes.get(due.id);
    const busy = Boolean(open);
    return (
      <>
        <section key={date} className={hero} aria-label={`${dayName}'s workout`}>
          {eyebrow}
          <HeroName>{due.name}</HeroName>
          <div className="grid w-full grid-cols-3 pt-[18px]">
            <HeroStat value={due.exercises.length} label={due.exercises.length === 1 ? "exercise" : "exercises"} />
            <HeroStat value={sets} label={sets === 1 ? "set" : "sets"} />
            <HeroStat value={estimateMinutes(due.exercises)} label="min" />
          </div>
          <div className="flex w-full gap-2.5 pt-[26px]">
            <Button
              variant="primary"
              size="lg"
              className="flex-1"
              onClick={() => onStart(due, date > today ? date : undefined)}
              loading={starting === due.id}
              disabled={busy}
            >
              {starting === due.id ? null : <Play className="size-[17px] fill-current" aria-hidden="true" />}
              {isToday ? "Start workout" : "Do it today"}
            </Button>
            <IconButton label={`Edit ${due.name}`} href={`/training/workout?id=${due.id}`} className="!size-[58px]">
              <Pencil className="size-5" strokeWidth={1.9} aria-hidden="true" />
            </IconButton>
          </div>
          <div className="flex w-full items-center justify-between gap-3 pt-3">
            <p className="min-w-0 text-caption text-ink-3">
              {busy
                ? "Finish the workout you have open first."
                : [
                    last ? `Last done ${formatShort(last.date)}` : "Not logged yet",
                    others.length > 0 ? `Also planned: ${others.map((w) => w.name).join(", ")}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
            </p>
            {date >= today && !busy ? (
              <button
                type="button"
                onClick={() => onMove(due)}
                className="pressable -my-2 -mr-2 min-h-11 shrink-0 rounded-full px-2 text-callout font-semibold text-ink-2"
              >
                Move or skip
              </button>
            ) : null}
          </div>
        </section>
        <div className="pt-3">
          <ExerciseList key={due.id} workout={due} last={last} trends={trends} unit={unit} isTimed={isTimed} />
        </div>
      </>
    );
  }

  return (
    <section key={date} className={hero} aria-label={dayName}>
      {eyebrow}
      <HeroName>Rest day</HeroName>
      <p className="max-w-[300px] pt-2 text-center text-callout text-ink-2">
        {!isToday
          ? "Nothing planned."
          : next
            ? `Nothing planned today. ${upNext}`
            : "None of your workouts are set to a day yet. Start one from the list below, or open it to pick its days."}
      </p>
      {away.map(({ move, workout }) => (
        <div key={move.id} className="mt-4 flex w-full items-center justify-between gap-3">
          <p className="min-w-0 text-callout text-ink-2">
            <span className="font-semibold text-ink">{workout.name}</span>{" "}
            {move.to_date === null
              ? "skipped"
              : `moved to ${move.to_date === today ? "today" : WEEKDAY_LONG[weekdayOf(move.to_date)]}`}
          </p>
          <Button size="sm" className="shrink-0" onClick={() => onPutBack(workout, move.from_date)}>
            Put back
          </Button>
        </div>
      ))}
      {isToday && next && !open ? (
        <Button
          size="lg"
          className="mt-[26px] w-full"
          onClick={() => onStart(next.workout, next.date)}
          loading={starting === next.workout.id}
        >
          {starting === next.workout.id ? null : <Play className="size-[17px] fill-current" aria-hidden="true" />}
          <span className="truncate">Do {next.workout.name} today</span>
        </Button>
      ) : null}
    </section>
  );
}

/** The week so far in one card: workouts done out of those planned, and what they added up to. */
export function WeekProgress({
  done,
  planned,
  volumeKg,
  sets,
  bests,
  unit,
}: {
  done: number;
  planned: number;
  volumeKg: number;
  sets: number;
  /** Personal bests set this week. */
  bests: number;
  unit: Unit;
}) {
  const total = Math.max(planned, done);
  const figure = (value: string, label: string, lit = false) => (
    <li className="flex items-baseline gap-1">
      <span className={cn("num text-body", lit ? "text-[#ffc7b6]" : "text-ink")}>{value}</span>
      {label}
    </li>
  );
  return (
    <section className="pane space-y-3" aria-label="This week">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="eyebrow">This week</h2>
        <p className="text-caption text-ink-2">
          <span className="num text-[1.375rem] leading-none text-ink">{done}</span>{" "}
          {planned > 0 ? `of ${total} done` : done === 1 ? "workout" : "workouts"}
        </p>
      </div>
      {total > 0 ? (
        <div className="flex gap-1.5" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={cn("h-2 flex-1 rounded-full", i < done ? "bg-accent" : "bg-white/[0.13]")} />
          ))}
        </div>
      ) : null}
      <ul className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-caption text-ink-2">
        {figure(Math.round(fromKg(volumeKg, unit)).toLocaleString("en-GB"), `${unit} lifted`)}
        {figure(sets.toLocaleString("en-GB"), sets === 1 ? "set" : "sets")}
        {figure(String(bests), bests === 1 ? "personal best" : "personal bests", bests > 0)}
      </ul>
    </section>
  );
}

/** The week as seven dots, for places that only need the count. */
export function WeekDots({
  workouts,
  moves,
  sessions,
  today,
}: {
  workouts: Workout[];
  moves: WorkoutMove[];
  sessions: Session[];
  today: string;
}) {
  const dates = weekDates(today);
  const doneOn = new Set(sessions.filter((s) => s.completed_at && dates.includes(s.date)).map((s) => s.date));
  const done = sessions.filter((s) => s.completed_at && dates.includes(s.date)).length;
  const planned = plannedDays(workouts, moves, today);

  return (
    <section className="material flex items-center justify-between gap-3 px-5 py-4" aria-label="This week">
      <div className="shrink-0">
        <h2 className="text-callout font-medium text-ink-2">This week</h2>
        <p className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="num text-title1 font-bold">{done}</span>
          <span className="text-callout text-ink-2">
            {planned > 0 ? `of ${planned} planned` : done === 1 ? "session" : "sessions"}
          </span>
        </p>
      </div>
      <ol className="flex gap-1">
        {dates.map((date) => {
          const d = weekdayOf(date);
          const scheduled = scheduledFor(workouts, moves, date).length > 0;
          const complete = doneOn.has(date);
          const ahead = scheduled && date >= today;
          return (
            <li key={date} className="flex flex-col items-center gap-1.5">
              <span
                className={cn(
                  "size-5 rounded-full border-2",
                  complete
                    ? "border-accent bg-accent"
                    : ahead
                      ? "border-line-strong"
                      : "border-transparent bg-white/[0.06]",
                )}
                role="img"
                aria-label={`${WEEKDAY_LONG[d]}: ${complete ? "session done" : ahead ? "planned" : "no session"}`}
              />
              <span
                className={cn("text-[0.6875rem] font-semibold", date === today ? "text-ink" : "text-ink-3")}
                aria-hidden="true"
              >
                {WEEKDAY_LETTER[d]}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
