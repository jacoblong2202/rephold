"use client";

import { Check, Dumbbell, Flame, Play, Plus, Scale, Utensils } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Spinner } from "@/components/ui/Button";
import { FlameMark } from "@/components/ui/FlameMark";
import { RollingNumber } from "@/components/ui/motion";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { nextStreakBadge } from "@/lib/badges";
import type { Row } from "@/lib/database.types";
import { formatTime, WEEKDAY_LONG, weekDates, weekdayOf } from "@/lib/dates";
import type { DayInfo, Workout } from "@/lib/day";
import { inHue } from "@/lib/habitLook";
import { haptic } from "@/lib/haptics";
import { scheduledFor, type WorkoutMove } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import type { Unit } from "@/lib/units";
import { bodyWeightNumber, type WeighIn } from "@/lib/weight";
import { Gauge, MACRO } from "./cards";

const whole = (n: number) => Math.round(n).toLocaleString("en-GB");
const BIG = "pane relative flex min-h-[148px] items-center justify-between gap-4 !rounded-[26px] !px-5 !py-[22px]";

// ──────────────────────────────────────────────────────────────── food ──

/** The day's calories: how many are left, large, and a ring of how far they have got. Opens Diet. */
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
        aria-label={`${whole(shown)} ${word.toLowerCase()}${goal === null ? "" : ` of ${whole(goal)}`}. Open Diet`}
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

// ──────────────────────────────────────────────────────────── training ──

/** Today's workout, large, with the one button that starts it, carries on, or shows it done. */
export function WorkoutCard({ day, hasWorkouts }: { day: DayInfo; hasWorkouts: boolean }) {
  const router = useRouter();
  const { startSession } = useStore();
  const [starting, setStarting] = useState(false);
  // The screen is kept, hidden, while the session is open, and its state with it. Left set,
  // this would still be spinning on the way back, and a discarded workout couldn't be restarted.
  useEffect(() => () => setStarting(false), []);

  const workout = day.scheduled.find((w) => w.id === day.session?.workout_id) ?? day.scheduled[0];
  const inProgress = Boolean(day.session && !day.session.completed_at);

  const frame = (href: string, aria: string, eyebrow: string, title: string, note: string, control: ReactNode) => (
    <section
      className={`${BIG} transition-transform duration-300 ease-out-quint has-[>a:active]:scale-[0.985]`}
      style={inHue("signal")}
      data-tour="workout"
    >
      <Link href={href} aria-label={aria} className="absolute inset-0 rounded-[26px]" />
      <div className="pointer-events-none min-w-0">
        <p className="eyebrow !text-accent">{eyebrow}</p>
        <p className="line-clamp-2 pt-1 text-[2.25rem] font-bold leading-[2.5rem] tracking-[-0.03em] [overflow-wrap:anywhere]">
          {title}
        </p>
        <p className="truncate pt-1.5 text-callout text-ink-2">{note}</p>
      </div>
      {control}
    </section>
  );
  const mark = (children: ReactNode) => (
    <span className="round pointer-events-none grid size-24 shrink-0 place-items-center rounded-full" aria-hidden="true">
      {children}
    </span>
  );

  if (!hasWorkouts) {
    return frame(
      "/training/workout",
      "No workouts yet. Add one",
      "Workout",
      "Add one",
      "No workouts yet",
      mark(<Plus className="size-7" strokeWidth={1.8} />),
    );
  }
  if (day.restDay || !workout) {
    return frame("/training", "Rest day. See your week", "Today", "Rest day", "See your week", mark(<Dumbbell className="size-7 text-ink-2" strokeWidth={1.8} />));
  }
  if (day.trained) {
    const name = day.session?.workout_name ?? workout.name;
    return frame(
      day.session ? `/training/session?id=${day.session.id}` : "/training",
      `${name}, done today. View it`,
      "Done today",
      name,
      "View the workout",
      <span className="pop-in pointer-events-none grid size-24 shrink-0 place-items-center rounded-full bg-accent text-on-hue" aria-hidden="true">
        <Check className="size-9" strokeWidth={2.6} />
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
  return frame(
    "/training",
    `${workout.name}${inProgress ? ", in progress" : ""}. Open your week to move or skip it`,
    inProgress ? "In progress" : "Today's workout",
    workout.name,
    size,
    <button
      type="button"
      onClick={start}
      disabled={starting}
      aria-label={`${inProgress ? "Continue" : "Start"} ${workout.name}`}
      className="pressable relative flex size-24 shrink-0 flex-col items-center justify-center gap-1 rounded-full bg-cta text-sm font-bold text-on-cta"
    >
      {starting ? <Spinner /> : <Play className="ml-0.5 size-6 fill-current" aria-hidden="true" />}
      {starting ? null : inProgress ? "Continue" : "Start"}
    </button>,
  );
}

/** The week's workouts, body weight and the streak, beside each other under the workout. */
export function TrainingTiles({
  today,
  streak,
  workouts,
  moves,
  sessions,
  weights,
  goalKg,
  unit,
}: {
  today: string;
  streak: number;
  workouts: Workout[];
  moves: WorkoutMove[];
  sessions: Row<"workout_sessions">[];
  /** Every weigh-in, oldest first. */
  weights: WeighIn[];
  goalKg: number | null;
  unit: Unit;
}) {
  const week = weekDates(today);
  const planned = week.reduce((sum, date) => sum + scheduledFor(workouts, moves, date).length, 0);
  const done = sessions.filter((s) => s.completed_at && s.date >= week[0] && s.date <= week[6]).length;
  const latest = weights.at(-1);
  // How far the weight has come from the first weigh-in towards the goal.
  const startKg = weights[0] ? Number(weights[0].weight_kg) : null;
  const nowKg = latest ? Number(latest.weight_kg) : null;
  const toGoal =
    goalKg === null || startKg === null || nowKg === null || startKg === goalKg
      ? 0
      : Math.max(0, Math.min(1, (startKg - nowKg) / (startKg - goalKg)));
  const next = nextStreakBadge(streak);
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
      <Tile
        href="/milestones"
        aria={`${streak} day streak. Open Milestones`}
        value={streak}
        unit={streak === 1 ? " day" : " days"}
        label="Streak"
      >
        <Gauge value={next ? streak / next : 1} size={60} stroke={6} color="#e8ae72">
          <FlameMark size={22} lit={streak > 0} className="text-ink-3" />
        </Gauge>
      </Tile>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────── lists ──

/** This week's planned workouts, a row a day: done, today, or still to come. */
export function WeekWorkouts({
  today,
  workouts,
  moves,
  sessions,
}: {
  today: string;
  workouts: Workout[];
  moves: WorkoutMove[];
  sessions: Row<"workout_sessions">[];
}) {
  const rows = weekDates(today).flatMap((date) =>
    scheduledFor(workouts, moves, date).map((workout) => ({
      date,
      workout,
      done: sessions.some((s) => s.date === date && s.completed_at && s.workout_id === workout.id),
    })),
  );
  if (rows.length === 0) {
    return (
      <Link href="/training" className="pane pressable flex flex-col items-center gap-3 !rounded-[22px] !py-7 text-center">
        <span className="round grid size-12 place-items-center rounded-full text-ink-2" aria-hidden="true">
          <Dumbbell className="size-5" strokeWidth={1.8} />
        </span>
        <span className="text-callout text-ink-2">
          {workouts.length === 0 ? "Add a workout and it shows up on its day" : "Nothing planned this week"}
        </span>
      </Link>
    );
  }
  return (
    <ul className="space-y-2" style={inHue("signal")}>
      {rows.map(({ date, workout, done }) => {
        const when = date === today ? "Today" : WEEKDAY_LONG[weekdayOf(date)];
        const state = done ? "Done" : date < today ? "Not done" : date === today ? "Up next" : "Planned";
        return (
          <li key={`${date}:${workout.id}`}>
            <Link
              href="/training"
              aria-label={`${when}: ${workout.name}. ${state}. Open Training`}
              className="pane pressable flex w-full items-center gap-3 !rounded-[22px] !px-3.5 !py-3"
            >
              <span
                className={`grid size-11 shrink-0 place-items-center rounded-[14px] ${
                  done ? "bg-cta text-on-cta" : "bg-fill text-[var(--color-signal)]"
                }`}
                aria-hidden="true"
              >
                {done ? <Check className="size-5" strokeWidth={2.4} /> : <Dumbbell className="size-5" strokeWidth={1.9} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-semibold leading-5">{workout.name}</span>
                <span className="block truncate text-xs leading-4 text-ink-2">
                  {when} · {workout.exercises.length} {workout.exercises.length === 1 ? "exercise" : "exercises"}
                </span>
              </span>
              <span className={`shrink-0 text-xs font-semibold ${done || date === today ? "text-ink" : "text-ink-2"}`}>
                {state}
              </span>
            </Link>
          </li>
        );
      })}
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

/** What has been eaten today, newest first. Each row opens Diet, where it can be changed. */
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
    <ul className="space-y-2">
      {[...logs]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((log) => (
          <li key={log.id}>
            <button
              type="button"
              onClick={() => onOpen(log.id)}
              aria-label={`${log.label?.trim() || "Protein"}. Open its nutrition`}
              className="pane pressable flex w-full items-center gap-3 !rounded-[22px] !px-3.5 !py-3 text-left"
            >
              {log.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element -- a tiny data URL made on the device
                <img src={log.thumb} alt="" className="size-11 shrink-0 rounded-[14px] object-cover" />
              ) : (
                <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-fill text-[var(--color-signal)]" aria-hidden="true">
                  <Utensils className="size-5" strokeWidth={1.9} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-semibold leading-5">{log.label?.trim() || "Protein"}</span>
                <span className="block truncate text-xs leading-4 text-ink-2">
                  {formatTime(log.created_at)} · {Math.round(log.grams)} g protein
                </span>
              </span>
              {log.calories !== null ? (
                <span className="num shrink-0 text-[1.0625rem]">
                  {whole(log.calories)} <span className="text-xs font-medium text-ink-2">kcal</span>
                </span>
              ) : null}
            </button>
          </li>
        ))}
    </ul>
  );
}
