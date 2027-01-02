"use client";

import { Check, Dumbbell, Flame, Footprints, Play, Plus, Scale, Utensils, type AppIcon } from "@/components/ui/icons";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Spinner } from "@/components/ui/Button";
import { RollingNumber } from "@/components/ui/motion";
import { ProgressRing } from "@/components/ui/ProgressRing";
import type { Row } from "@/lib/database.types";
import { formatTime, WEEKDAY_LONG, weekDates, weekdayOf } from "@/lib/dates";
import type { DayInfo, Workout } from "@/lib/day";
import { inHue, type Hue } from "@/lib/habitLook";
import { haptic } from "@/lib/haptics";
import { formatKm, formatPace, formatRunTime, paceOf, plannedRunsFor, planName, weekRuns, type Run, type RunPlan } from "@/lib/run";
import { scheduledFor, type WorkoutMove } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import type { Unit } from "@/lib/units";
import { bodyWeightNumber, type WeighIn } from "@/lib/weight";
import { Gauge, MACRO } from "./cards";

const whole = (n: number) => Math.round(n).toLocaleString("en-GB");
const BIG = "pane relative flex min-h-[148px] items-center justify-between gap-4 !rounded-[26px] !px-5 !py-[22px]";

// ──────────────────────────────────────────────────────────────── food ──

/** The day's calories: how many are left, large, and a ring of how far they have got. Opens the day's food. */
export function CaloriesCard({ day, goal }: { day: DayInfo; goal: number | null }) {
  const left = goal === null ? null : goal - day.calories;
  const shown = left === null ? day.calories : Math.abs(left);
  const word = left === null ? "Calories eaten" : left >= 0 ? "Calories left" : "Calories over";
  return (
    <section
      className={`${BIG} transition-transform duration-300 ease-out-quint has-[>a:active]:scale-[0.985]`}
      style={inHue("signal")}
    >
      <Link
        href="/diet"
        aria-label={`${whole(shown)} ${word.toLowerCase()}${goal === null ? "" : ` of ${whole(goal)}`}. Open the day's food`}
        className="absolute inset-0 rounded-[26px]"
      />
      <div className="pointer-events-none min-w-0">
        <p className="num text-[3.25rem] leading-[3.25rem]">
          <RollingNumber value={Math.round(shown)} className="hero-in" />
        </p>
        <p className="flex items-center gap-2 pt-2 text-callout text-ink-2">
          {word}
          {goal !== null ? (
            <span className="rounded-full bg-fill px-2 py-0.5 text-xs font-semibold text-ink">of {whole(goal)}</span>
          ) : null}
        </p>
      </div>
      <div className="pointer-events-none">
        <ProgressRing value={goal ? day.calories / goal : 0} size={104} stroke={9} track="rgb(245 245 242 / 0.12)">
          <Flame className="size-6 fill-current text-ink" strokeWidth={0} aria-hidden="true" />
        </ProgressRing>
      </div>
    </section>
  );
}

/** A small card under the big one: a number, what it counts, and a dial. */
export function Tile({
  href,
  aria,
  value,
  unit,
  label,
  children,
}: {
  href: string;
  aria: string;
  value: ReactNode;
  unit?: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} aria-label={aria} className="pane pressable flex min-w-0 flex-col gap-3 !rounded-[22px] !px-3 !pb-3.5 !pt-3">
      <span className="block min-w-0" aria-hidden="true">
        <span className="num block truncate text-[1.375rem] leading-6">
          {value}
          {unit ? <span className="text-xs font-medium text-ink-2">{unit}</span> : null}
        </span>
        <span className="block truncate pt-0.5 text-xs leading-4 text-ink-2">{label}</span>
      </span>
      <span className="self-center" aria-hidden="true">
        {children}
      </span>
    </Link>
  );
}

function MacroCard({ kind, total, goal }: { kind: keyof typeof MACRO; total: number; goal: number | null }) {
  const { name, color, icon: Icon } = MACRO[kind];
  const left = goal === null ? null : goal - total;
  const shown = Math.round(left === null ? total : Math.abs(left));
  const word = left === null ? "eaten" : left >= 0 ? "left" : "over";
  return (
    <Tile
      href="/diet"
      aria={`${name}: ${shown} grams ${word}${goal === null ? "" : ` of ${goal}`}`}
      value={<RollingNumber value={shown} />}
      unit="g"
      label={`${name} ${word}`}
    >
      <Gauge value={goal ? total / goal : 0} size={60} stroke={6} color={color}>
        <Icon className="size-5" style={{ color }} strokeWidth={2} />
      </Gauge>
    </Tile>
  );
}

export function MacroCards({ day, profile }: { day: DayInfo; profile: Row<"profiles"> }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <MacroCard kind="protein" total={day.proteinTotal} goal={day.proteinTarget} />
      <MacroCard kind="carbs" total={day.carbs} goal={profile.carbs_target_g} />
      <MacroCard kind="fat" total={day.fat} goal={profile.fat_target_g} />
    </div>
  );
}

// ──────────────────────────────────────────────── training and running ──

/** The button at the foot of a half card: the one that starts something, a tick once it is done, or a quiet word. */
export const HALF_CTA = "pressable relative flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-cta text-sm font-bold text-on-cta";
export const HALF_DONE = "pop-in pointer-events-none flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-accent text-sm font-bold text-on-hue";
export const HALF_QUIET = "pointer-events-none flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-fill text-sm font-semibold text-ink";

/**
 * Half of Home's second page: today's workout on the left, today's run on the right, together as
 * tall as the calories card so nothing under them moves in a swipe. The whole card opens its area; the button at its foot does the one thing that matters now.
 */
export function HalfCard({
  hue,
  icon: Icon,
  href,
  aria,
  eyebrow,
  title,
  note,
  tour,
  children,
}: {
  hue: Hue;
  icon: AppIcon;
  href: string;
  aria: string;
  eyebrow: string;
  title: string;
  /** A line under the title. Left out when the title says it all. */
  note?: string;
  tour?: string;
  children: ReactNode;
}) {
  return (
    <section
      className="pane relative flex h-[148px] min-w-0 flex-col gap-2 !rounded-[26px] !px-3.5 !pb-3 !pt-3.5 transition-transform duration-300 ease-out-quint has-[>a:active]:scale-[0.985]"
      style={inHue(hue)}
      data-tour={tour}
    >
      <Link href={href} aria-label={aria} className="absolute inset-0 rounded-[26px]" />
      <p className="eyebrow pointer-events-none flex items-center gap-2 !text-accent">
        <Icon className="size-[18px] shrink-0" strokeWidth={2} aria-hidden="true" />
        <span className="truncate">{eyebrow}</span>
      </p>
      <div className="pointer-events-none flex min-w-0 flex-1 flex-col justify-center">
        <p className="truncate text-[1.625rem] font-bold leading-7 tracking-[-0.03em]">{title}</p>
        {note ? <p className="truncate text-xs leading-4 text-ink-2">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Today's workout, with the one button that starts it, carries on, or shows it done. */
export function WorkoutCard({ day, hasWorkouts }: { day: DayInfo; hasWorkouts: boolean }) {
  const router = useRouter();
  const { startSession } = useStore();
  const [starting, setStarting] = useState(false);
  // The screen is kept, hidden, while the session is open, and its state with it. Left set,
  // this would still be spinning on the way back, and a discarded workout couldn't be restarted.
  useEffect(() => () => setStarting(false), []);

  const workout = day.scheduled.find((w) => w.id === day.session?.workout_id) ?? day.scheduled[0];
  const inProgress = Boolean(day.session && !day.session.completed_at);
  const card = (href: string, aria: string, title: string, note: string | undefined, control: ReactNode) => (
    <HalfCard hue="signal" icon={Dumbbell} href={href} aria={aria} eyebrow="Workout" title={title} note={note} tour="workout">
      {control}
    </HalfCard>
  );

  if (!hasWorkouts) {
    return card(
      "/training/workout",
      "No workouts yet. Add one",
      "Add one",
      "No workouts yet",
      <span className={HALF_QUIET} aria-hidden="true">
        <Plus className="size-4" strokeWidth={2.4} />
        Add
      </span>,
    );
  }
  if (day.restDay || !workout) {
    return card("/training", "Rest day. See your week", "Rest day", undefined, <span className={HALF_QUIET} aria-hidden="true">See the week</span>);
  }
  if (day.trained) {
    const name = day.session?.workout_name ?? workout.name;
    return card(
      day.session ? `/training/session?id=${day.session.id}` : "/training",
      `${name}, done today. View it`,
      name,
      "Done today",
      <span className={HALF_DONE} aria-hidden="true">
        <Check className="size-4" strokeWidth={2.8} />
        Done
      </span>,
    );
  }

  async function start() {
    haptic("medium");
    setStarting(true);
    const id = await startSession(workout);
    if (id) router.push(`/training/session?id=${id}`);
    else setStarting(false);
  }
  const size = `${workout.exercises.length} exercise${workout.exercises.length === 1 ? "" : "s"}`;
  return card(
    "/training",
    `${workout.name}${inProgress ? ", in progress" : ""}. Open your week to move or skip it`,
    workout.name,
    inProgress ? "In progress" : size,
    <button type="button" onClick={start} disabled={starting} aria-label={`${inProgress ? "Continue" : "Start"} ${workout.name}`} className={HALF_CTA}>
      {starting ? <Spinner /> : <Play className="size-4 fill-current" aria-hidden="true" />}
      {starting ? null : inProgress ? "Continue" : "Start"}
    </button>,
  );
}

/** The week's workouts, its running and body weight, beside each other under the two cards. The streak has its place in the header. */
export function TrainingTiles({
  today,
  workouts,
  moves,
  sessions,
  runs,
  plans,
  runGoalKm,
  weights,
  goalKg,
  unit,
}: {
  today: string;
  workouts: Workout[];
  moves: WorkoutMove[];
  sessions: Row<"workout_sessions">[];
  runs: Run[];
  plans: RunPlan[];
  runGoalKm: number | null;
  /** Every weigh-in, oldest first. */
  weights: WeighIn[];
  goalKg: number | null;
  unit: Unit;
}) {
  const week = weekDates(today);
  const planned = week.reduce((sum, date) => sum + scheduledFor(workouts, moves, date).length, 0);
  const done = sessions.filter((s) => s.completed_at && s.date >= week[0] && s.date <= week[6]).length;
  const ran = weekRuns(runs, plans, today);
  const target = runGoalKm ?? (ran.plannedKm > 0 ? ran.plannedKm : null);
  const latest = weights.at(-1);
  // How far the weight has come from the first weigh-in towards the goal.
  const startKg = weights[0] ? Number(weights[0].weight_kg) : null;
  const nowKg = latest ? Number(latest.weight_kg) : null;
  const toGoal =
    goalKg === null || startKg === null || nowKg === null || startKg === goalKg
      ? 0
      : Math.max(0, Math.min(1, (startKg - nowKg) / (startKg - goalKg)));
  return (
    <div className="grid grid-cols-3 gap-2" style={inHue("signal")}>
      <Tile
        href="/training"
        aria={`${done} of ${planned} workouts done this week. Open Training`}
        value={done}
        unit={` / ${planned}`}
        label="Workouts"
      >
        <Gauge value={planned ? done / planned : 0} size={60} stroke={6} color="var(--color-signal)">
          <Dumbbell className="size-5 text-[var(--color-signal)]" strokeWidth={2} />
        </Gauge>
      </Tile>
      <Tile
        href="/running"
        aria={`${formatKm(ran.distanceM, 1)} kilometres run this week${target ? ` of ${Math.round(target)}` : ""}. Open Running`}
        value={formatKm(ran.distanceM, 1)}
        unit={target ? ` / ${Math.round(target)} km` : " km"}
        label="Running"
      >
        <Gauge value={target ? ran.distanceM / (target * 1000) : ran.distanceM > 0 ? 1 : 0} size={60} stroke={6} color="var(--color-run)">
          <Footprints className="size-5 text-run" strokeWidth={2} />
        </Gauge>
      </Tile>
      <Tile
        href="/weight?from=today"
        aria={latest ? `Body weight ${bodyWeightNumber(latest.weight_kg, unit)} ${unit}. Open Weight` : "No weigh-in yet. Open Weight"}
        value={latest ? bodyWeightNumber(latest.weight_kg, unit) : "–"}
        unit={latest ? ` ${unit}` : undefined}
        label="Weight"
      >
        <Gauge value={toGoal} size={60} stroke={6} color="var(--color-habit)">
          <Scale className="size-5 text-habit" strokeWidth={2} />
        </Gauge>
      </Tile>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────── lists ──

type WeekRow = { key: string; date: string; run: boolean; href: string; name: string; detail?: string; state: string; done: boolean; km?: string };

/**
 * The week's workouts and runs in one list, a card a day: done, today, or still to come.
 * A day with both a workout and a run holds them in the one card.
 */
export function WeekPlan({
  today,
  workouts,
  moves,
  sessions,
  runs,
  plans,
}: {
  today: string;
  workouts: Workout[];
  moves: WorkoutMove[];
  sessions: Row<"workout_sessions">[];
  runs: Run[];
  plans: RunPlan[];
}) {
  const dates = weekDates(today);
  const open = (date: string) => (date < today ? "Not done" : date === today ? "Up next" : "Planned");
  const ranThisWeek = runs.filter((r) => r.date >= dates[0] && r.date <= dates[6]);
  const rows = dates.flatMap((date): WeekRow[] => [
    ...scheduledFor(workouts, moves, date).map((workout) => {
      const done = sessions.some((s) => s.date === date && s.completed_at && s.workout_id === workout.id);
      return {
        key: `w:${date}:${workout.id}`,
        date,
        run: false,
        href: "/training",
        name: workout.name,
        detail: `${workout.exercises.length} ${workout.exercises.length === 1 ? "exercise" : "exercises"}`,
        state: done ? "Done" : open(date),
        done,
      };
    }),
    ...ranThisWeek
      .filter((r) => r.date === date)
      .map((run) => ({
        key: `r:${run.id}`,
        date,
        run: true,
        href: `/running/summary?id=${run.id}`,
        name: run.name,
        detail: `${formatRunTime(run.duration_s)} · ${formatPace(paceOf(run.distance_m, run.duration_s))} /km`,
        state: "Done",
        done: true,
        km: formatKm(run.distance_m),
      })),
    // A planned run is taken as done by a run on its day, whether or not it was started from the plan.
    ...(ranThisWeek.some((r) => r.date === date) ? [] : plannedRunsFor(plans, date)).map((plan) => ({
      key: `p:${date}:${plan.id}`,
      date,
      run: true,
      href: date === today ? `/running/run?plan=${plan.id}` : "/running",
      name: planName(plan),
      state: open(date),
      done: false,
    })),
  ]);
  if (rows.length === 0) {
    return (
      <Link href="/training" className="pane pressable flex flex-col items-center gap-3 !rounded-[22px] !py-7 text-center">
        <span className="round grid size-12 place-items-center rounded-full text-ink-2" aria-hidden="true">
          <Dumbbell className="size-5" strokeWidth={1.8} />
        </span>
        <span className="text-callout text-ink-2">
          {workouts.length === 0 && plans.length === 0 ? "Add a workout or plan a run and it shows up on its day" : "Nothing planned this week"}
        </span>
      </Link>
    );
  }
  const days = dates.map((date) => rows.filter((row) => row.date === date)).filter((day) => day.length > 0);
  return (
    <ul className="space-y-2">
      {days.map((day) => (
        <li key={day[0].date} className="pane divide-y divide-line overflow-hidden !rounded-[22px] !p-0">
          {day.map((row) => {
            const when = row.date === today ? "Today" : WEEKDAY_LONG[weekdayOf(row.date)];
            const Icon = row.run ? Footprints : Dumbbell;
            return (
              <Link
                key={row.key}
                href={row.href}
                aria-label={`${when}: ${row.name}${row.km ? `, ${row.km} kilometres` : ""}. ${row.state}`}
                className="pressable flex w-full items-center gap-3 px-3.5 py-3"
              >
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-[14px] ${
                    row.done ? "bg-cta text-on-cta" : row.run ? "bg-fill text-run" : "bg-fill text-[var(--color-signal)]"
                  }`}
                  aria-hidden="true"
                >
                  {row.done ? <Check className="size-5" strokeWidth={2.4} /> : <Icon className="size-5" strokeWidth={1.9} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold leading-5">{row.name}</span>
                  <span className="flex min-w-0 items-center gap-1 text-xs leading-4 text-ink-2">
                    {row.done ? <Icon className={`size-3 shrink-0 ${row.run ? "text-run" : "text-[var(--color-signal)]"}`} strokeWidth={2.2} aria-hidden="true" /> : null}
                    <span className="truncate">
                      {when}
                      {row.detail ? ` · ${row.detail}` : ""}
                    </span>
                  </span>
                </span>
                {row.km ? (
                  <span className="num shrink-0 text-[1.0625rem]">{row.km} km</span>
                ) : (
                  <span className={`shrink-0 text-xs font-semibold ${row.done || row.date === today ? "text-ink" : "text-ink-2"}`}>{row.state}</span>
                )}
              </Link>
            );
          })}
        </li>
      ))}
    </ul>
  );
}

export function ListHead({ title, href, link }: { title: string; href: string; link: string }) {
  return (
    <div className="flex items-center justify-between px-1 pt-1">
      <h2 className="text-[1.25rem] font-bold leading-7 tracking-[-0.01em]">{title}</h2>
      <Link href={href} className="pressable -mr-1 flex min-h-11 items-center px-1 text-callout font-semibold text-ink-2">
        {link}
      </Link>
    </div>
  );
}

/** What has been eaten today, newest first. Each row opens the food, where it can be changed. */
export function LoggedToday({ logs, onOpen }: { logs: Row<"protein_logs">[]; onOpen: (id: string) => void }) {
  if (logs.length === 0) {
    return (
      <div className="pane flex flex-col items-center gap-3 !rounded-[22px] !py-7 text-center">
        <span className="round grid size-12 place-items-center rounded-full text-ink-2" aria-hidden="true">
          <Utensils className="size-5" strokeWidth={1.8} />
        </span>
        <p className="text-callout text-ink-2">Tap + to log your first meal of the day</p>
      </div>
    );
  }
  return (
    <ul className="space-y-2.5">
      {[...logs]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((log) => {
          const name = log.label?.trim() || "Protein";
          const full = log.calories !== null;
          return (
            <li key={log.id}>
              <button
                type="button"
                onClick={() => onOpen(log.id)}
                aria-label={`${name}, ${formatTime(log.created_at)}: ${
                  full
                    ? `${whole(log.calories ?? 0)} kilocalories, ${Math.round(log.grams)} grams of protein, ${Math.round(log.carbs_g ?? 0)} of carbs, ${Math.round(log.fat_g ?? 0)} of fat`
                    : `${Math.round(log.grams)} grams of protein`
                }. Open its nutrition`}
                className="pane pressable flex min-h-[108px] w-full items-stretch overflow-hidden !rounded-[22px] !p-0 text-left"
              >
                {log.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a small data URL made on the device
                  <img src={log.thumb} alt="" className="w-[108px] shrink-0 self-stretch object-cover" />
                ) : (
                  <span className="grid w-[108px] shrink-0 place-items-center bg-fill text-[var(--color-signal)]" aria-hidden="true">
                    <Utensils className="size-7" />
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col justify-between gap-2 px-4 py-3.5" aria-hidden="true">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-body font-semibold leading-5">{name}</span>
                    <span className="num shrink-0 text-xs text-ink-3">{formatTime(log.created_at)}</span>
                  </span>
                  <span className="flex items-baseline gap-1.5">
                    <span className="num text-[1.375rem] leading-6">{full ? whole(log.calories ?? 0) : Math.round(log.grams)}</span>
                    <span className="text-callout text-ink-2">{full ? "kcal" : "g protein"}</span>
                  </span>
                  {full ? (
                    <span className="flex items-center gap-4">
                      <Macro kind="protein" grams={log.grams} />
                      <Macro kind="carbs" grams={log.carbs_g ?? 0} />
                      <Macro kind="fat" grams={log.fat_g ?? 0} />
                    </span>
                  ) : (
                    <span className="text-xs text-ink-3">Protein only</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
    </ul>
  );
}

/** One macro on a logged food: its icon in its own colour, then the grams. */
function Macro({ kind, grams }: { kind: keyof typeof MACRO; grams: number }) {
  const { color, icon: Icon } = MACRO[kind];
  return (
    <span className="flex items-center gap-1.5">
      <Icon className="size-4 shrink-0" style={{ color }} />
      <span className="num text-[0.8125rem] leading-4 text-ink-2">{Math.round(grams)}g</span>
    </span>
  );
}
