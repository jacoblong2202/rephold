"use client";

import { motion } from "framer-motion";
import { Check, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { EASE } from "@/components/ui/motion";
import { cn } from "@/lib/cn";
import type { Row } from "@/lib/database.types";
import { formatShort } from "@/lib/dates";
import {
  emptyGroups,
  formatSets,
  groupCredit,
  GROUP_LABEL,
  MUSCLE_LABEL,
  muscleCredit,
  type Exercise,
  type Group,
  type Muscle,
} from "@/lib/exercises";
import { nextWorkout, whenLabel, type PlanItem } from "@/lib/plan";
import {
  findRecord,
  formatClock,
  formatDuration,
  liftedLike,
  recordLabel,
  sessionSeconds,
  totalVolumeKg,
  type Bests,
  type RecordKind,
} from "@/lib/session";
import { useStore } from "@/lib/store";
import { estimate1rm, formatSet, formatWeight, fromKg, type Unit } from "@/lib/units";
import { WeekDots } from "./WeekPlan";

type SetLog = Row<"set_logs">;

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Whether today's best set beat the last session's: a stronger top set for weighted
 * lifts, more reps (or a longer hold) for everything else.
 */
function beatLastTime(sets: SetLog[], prev: SetLog[] | undefined, timed: boolean) {
  if (!prev?.length || sets.length === 0) return false;
  const strength = (list: SetLog[]) =>
    Math.max(...list.map((s) => (timed ? Number(s.weight_kg) : estimate1rm(s.weight_kg, s.reps))));
  const now = strength(sets);
  const before = strength(prev);
  if (now > 0 || before > 0) return round1(now) > round1(before);
  return Math.max(...sets.map((s) => s.reps)) > Math.max(...prev.map((s) => s.reps));
}

/** Everything a finished session can say about itself. Worked out once, shown twice. */
export type SessionStats = {
  /** How long it ran. Null when the times make no sense. */
  seconds: number | null;
  sets: number;
  /** Reps across lifts. Holds are left out: theirs are seconds. */
  reps: number;
  liftedKg: number;
  /** The same in the person's unit, rounded. */
  lifted: number;
  exercises: {
    item: PlanItem;
    sets: SetLog[];
    timed: boolean;
    record: { set: SetLog; kind: RecordKind } | null;
    improved: boolean;
  }[];
  records: number;
  improved: number;
  /** Sets each muscle took part in, most first. A muscle that only assisted gets half a set. */
  muscles: { muscle: Muscle; sets: number }[];
  groups: Record<Group, number>;
};

export function sessionStats({
  session,
  plan,
  logs,
  bests,
  previous,
  unit,
  exerciseInfo,
}: {
  session: Row<"workout_sessions">;
  plan: PlanItem[];
  logs: SetLog[];
  bests: Map<string, Bests>;
  previous: Map<string, SetLog[]>;
  unit: Unit;
  exerciseInfo: (name: string) => Exercise | null;
}): SessionStats {
  const isTimed = (name: string) => exerciseInfo(name)?.timed ?? false;
  const exercises = plan
    .map((item) => {
      const sets = logs.filter((l) => l.exercise_name === item.name).sort((a, b) => a.set_number - b.set_number);
      const timed = isTimed(item.name);
      const found = findRecord(sets, bests.get(item.name), timed);
      const set = found ? sets.find((s) => s.set_number === found.set) : undefined;
      return {
        item,
        sets,
        timed,
        record: found && set ? { set, kind: found.kind } : null,
        improved: beatLastTime(sets, previous.get(item.name), timed),
      };
    })
    .filter((e) => e.sets.length > 0);

  const byMuscle = new Map<Muscle, number>();
  const groups = emptyGroups();
  for (const { item, sets } of exercises) {
    const info = exerciseInfo(item.name);
    if (!info) continue;
    for (const [muscle, value] of Object.entries(muscleCredit(info)) as [Muscle, number][]) {
      byMuscle.set(muscle, (byMuscle.get(muscle) ?? 0) + value * sets.length);
    }
    for (const [group, value] of Object.entries(groupCredit(info)) as [Group, number][]) {
      groups[group] += value * sets.length;
    }
  }

  const liftedKg = totalVolumeKg(logs, isTimed);
  return {
    seconds: session.completed_at ? sessionSeconds(session.started_at, session.completed_at) : null,
    sets: logs.length,
    reps: logs.reduce((n, l) => (isTimed(l.exercise_name) ? n : n + l.reps), 0),
    liftedKg,
    lifted: Math.round(fromKg(liftedKg, unit)),
    exercises,
    records: exercises.filter((e) => e.record).length,
    improved: exercises.filter((e) => e.improved).length,
    muscles: [...byMuscle].map(([muscle, sets]) => ({ muscle, sets })).sort((a, b) => b.sets - a.sets),
    groups,
  };
}

/**
 * How far the count-up has got, straight after finishing. A number's slot stays empty until
 * that number has flown into it, and the rest of the page waits for the last one.
 */
export type Tally = { landed: readonly string[]; done: boolean };

/**
 * A finished session, in full: the numbers, the records, every muscle it reached, the week
 * so far and each exercise set by set. Straight after finishing, the numbers are counted in
 * one at a time (`WorkoutComplete`) and the rest rises in under them; opened later from
 * history it is the same page under a quieter heading, all there at once.
 */
export function SessionSummary({
  session,
  stats,
  unit,
  justFinished,
  tally = null,
}: {
  session: Row<"workout_sessions">;
  stats: SessionStats;
  unit: Unit;
  justFinished: boolean;
  tally?: Tally | null;
}) {
  const { data, today } = useStore();
  const next = justFinished && data && today ? nextWorkout(data.workouts, data.moves, today) : null;
  const like = liftedLike(stats.liftedKg);
  const time =
    stats.seconds !== null && stats.seconds >= 60
      ? formatClock(stats.seconds)
      : (formatDuration(session.started_at, session.completed_at) ?? "–");
  const recordSets = new Set(stats.exercises.flatMap((e) => (e.record ? [e.record.set.id] : [])));
  // While the numbers are being counted in, each slot shows once its number has arrived.
  const counting = tally !== null && !tally.done;
  const has = (key: string) => !counting || tally.landed.includes(key);
  const rest = !counting;
  // Everything under the numbers comes up in turn once the count is over.
  let order = 0;
  const rise = (node: ReactNode) =>
    tally ? (
      <div className="tally-in" style={{ animationDelay: `${120 + order++ * 110}ms` }}>
        {node}
      </div>
    ) : (
      node
    );

  return (
    <>
      <section className="material p-5" aria-label="Session summary" data-tally-card="">
        {justFinished ? (
          <div className="flex flex-col items-center text-center">
            <Tick still={tally === null} />
            <h2 className="pt-3 text-title1 font-bold tracking-tight">Workout complete</h2>
            <p className="max-w-full truncate text-callout text-ink-2">{formatShort(session.date)}</p>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
              <Check className="size-6" strokeWidth={3} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-title2 font-semibold tracking-tight">Completed</h2>
              <p className="truncate text-callout text-ink-2">{formatShort(session.date)}</p>
            </div>
          </div>
        )}
        <dl className="mt-5 grid grid-cols-3 gap-y-5">
          <Stat pop={tally !== null} name="time" shown={has("time")} label="Time" value={time} />
          <Stat pop={tally !== null} name="sets" shown={has("sets")} label="Sets" value={String(stats.sets)} />
          <Stat
            pop={tally !== null}
            name="exercises"
            shown={has("exercises")}
            label="Exercises"
            value={String(stats.exercises.length)}
          />
          <Stat
            pop={tally !== null}
            name="reps"
            shown={has("reps")}
            label="Reps"
            value={stats.reps.toLocaleString("en-GB")}
          />
          <Stat
            pop={tally !== null}
            name="lifted"
            shown={has("lifted")}
            label="Lifted"
            value={stats.lifted.toLocaleString("en-GB")}
            unit={unit}
          />
          <Stat
            pop={tally !== null}
            name="records"
            shown={has("records")}
            label="Records"
            value={String(stats.records)}
            hot={stats.records > 0}
          />
        </dl>
        {like && rest ? (
          <p className={cn("mt-5 border-t border-line pt-3.5 text-callout text-ink-2", tally && "tally-in")}>{like}</p>
        ) : null}
      </section>

      {rest && stats.records > 0
        ? rise(
            <section className="rounded-card border border-record/40 bg-record-dim p-5" aria-label="Records">
              <h2 className="flex items-center gap-2 text-headline font-semibold text-record">
                <span aria-hidden="true">🔥</span>
                {stats.records === 1 ? "1 record" : `${stats.records} records`}
              </h2>
              <ul className="mt-3 space-y-2.5">
                {stats.exercises.map(({ item, record, timed }) =>
                  record ? (
                    <li key={item.name} className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-body font-semibold">{item.name}</span>
                        <span className="block text-caption text-ink-2">{recordLabel(record.kind, timed)}</span>
                      </span>
                      <span className="num shrink-0 text-title2 font-bold text-record">
                        {record.kind === "reps"
                          ? `${record.set.reps} ${timed ? "s" : "reps"}`
                          : record.kind === "weight"
                            ? formatWeight(record.set.weight_kg, unit)
                            : formatSet(record.set.weight_kg, record.set.reps, unit)}
                      </span>
                    </li>
                  ) : null,
                )}
              </ul>
            </section>,
          )
        : null}

      {rest && stats.muscles.length > 0 ? rise(<MusclesHit stats={stats} />) : null}

      {rest && justFinished && data && today
        ? rise(
            <div className="space-y-3">
              <WeekDots workouts={data.workouts} moves={data.moves} sessions={data.sessions} today={today} />
              {next ? (
                <p className="px-1 text-callout text-ink-2">
                  Next up: {next.workout.name}, {whenLabel(next.date, next.inDays)}.
                </p>
              ) : null}
            </div>,
          )
        : null}

      {!rest ? null : stats.exercises.length > 0 ? (
        rise(
          <ul className="material divide-y divide-line px-5">
            {stats.exercises.map(({ item, sets, timed, improved }) => (
              <li key={item.name} className="py-3.5">
                <p className="flex items-center justify-between gap-3 text-body font-semibold">
                  <span className="min-w-0 truncate">{item.name}</span>
                  {improved ? (
                    <span className="flex shrink-0 items-center gap-1 text-caption font-semibold text-ink-2">
                      <TrendingUp className="size-3.5 text-accent" aria-hidden="true" />
                      Up on last time
                    </span>
                  ) : null}
                </p>
                <p className="num flex flex-wrap gap-x-4 text-callout text-ink-2">
                  {sets.map((s) => (
                    <span key={s.id} className={cn(recordSets.has(s.id) && "font-bold text-record")}>
                      {recordSets.has(s.id) ? "🔥 " : ""}
                      {formatSet(s.weight_kg, s.reps, unit, timed, s.band)}
                    </span>
                  ))}
                </p>
              </li>
            ))}
          </ul>,
        )
      ) : (
        <p className="material px-5 py-5 text-callout text-ink-2">No sets were logged in this session.</p>
      )}
    </>
  );
}

/** The tick lands with a spring and one ring ripples out. `still` is for when nothing is being celebrated. */
function Tick({ still }: { still: boolean }) {
  return (
    <span className="relative grid size-16 place-items-center" aria-hidden="true">
      {still ? null : (
        <motion.span
          className="absolute inset-0 rounded-full border-2 border-accent"
          initial={{ scale: 0.8, opacity: 0.7 }}
          animate={{ scale: 1.9, opacity: 0 }}
          transition={{ duration: 0.9, delay: 0.2, ease: EASE }}
        />
      )}
      <motion.span
        className="grid size-16 place-items-center rounded-full bg-accent text-on-accent shadow-[0_10px_40px_color-mix(in_oklab,var(--color-accent)_30%,transparent)]"
        initial={still ? false : { scale: 0.3, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 15, delay: 0.1 }}
      >
        <Check className="size-9" strokeWidth={3} />
      </motion.span>
    </span>
  );
}

/** Every muscle the session reached, most worked first, with the part of the body each belongs to. */
function MusclesHit({ stats }: { stats: SessionStats }) {
  const max = Math.max(...stats.muscles.map((m) => m.sets), 1);
  const groups = (Object.entries(stats.groups) as [Group, number][])
    .filter(([, sets]) => sets > 0)
    .sort((a, b) => b[1] - a[1]);
  return (
    <section className="material p-5" aria-label="Muscles hit">
      <h2 className="flex items-baseline justify-between gap-3">
        <span className="text-headline font-semibold">Muscles hit</span>
        <span className="text-caption text-ink-3">sets</span>
      </h2>
      <ul className="mt-3.5 space-y-3">
        {stats.muscles.map(({ muscle, sets }, index) => (
          <li key={muscle}>
            <p className="flex items-baseline justify-between gap-3">
              <span className={cn("truncate text-callout font-medium", index === 0 ? "text-ink" : "text-ink-2")}>
                {MUSCLE_LABEL[muscle]}
              </span>
              <span className="num text-headline font-bold leading-none">{formatSets(sets)}</span>
            </p>
            <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
              <span
                className="fill-in block h-full rounded-full bg-accent"
                style={{ width: `${(sets / max) * 100}%`, animationDelay: `${200 + index * 70}ms` }}
              />
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3.5">
        {groups.map(([group, sets]) => (
          <span key={group} className="rounded-full bg-fill px-3 py-1.5 text-caption font-semibold text-ink-2">
            {GROUP_LABEL[group]} <span className="num text-ink">{formatSets(sets)}</span>
          </span>
        ))}
      </p>
    </section>
  );
}

function Stat({
  name,
  shown,
  pop,
  label,
  value,
  unit,
  hot,
}: {
  /** What the count-up calls this number, so it can find the slot to fly to. */
  name: string;
  /** False while its number is still on its way. The slot keeps its place and waits, faint. */
  shown: boolean;
  /** Whether arriving is an event: only straight after finishing. */
  pop: boolean;
  label: string;
  value: string;
  unit?: string;
  hot?: boolean;
}) {
  return (
    <div className="px-1 text-center">
      <dt className={cn("text-caption font-medium text-ink-2 transition-opacity duration-300", !shown && "opacity-40")}>
        {label}
      </dt>
      {/* Keyed on arriving, so the number lands with a pop rather than just appearing. */}
      <dd
        key={shown ? "in" : "out"}
        className={cn(
          "flex items-baseline justify-center gap-1 pt-1",
          hot && "text-record",
          shown ? pop && "stat-land" : "opacity-0",
        )}
      >
        {hot ? (
          <span className="text-callout" aria-hidden="true">
            🔥
          </span>
        ) : null}
        <span className="num text-title2 font-bold" data-stat={name}>
          {value}
        </span>
        {unit ? <span className="text-caption text-ink-2">{unit}</span> : null}
      </dd>
    </div>
  );
}
