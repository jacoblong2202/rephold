"use client";

import { ChevronRight, Medal, Minus, TrendingDown, TrendingUp } from "@/components/ui/icons";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Segmented } from "@/components/ui/controls";
import { Sparkline } from "@/components/ui/Sparkline";
import { Stat } from "@/components/ui/Stat";
import { Bars } from "@/components/you/Bars";
import { cn } from "@/lib/cn";
import { formatShort } from "@/lib/dates";
import type { Period, TrainingOverview } from "@/lib/overview";
import {
  liftTrends,
  muscleBalance,
  type LiftTrend,
  type ProgressSession,
  type RecordEvent,
} from "@/lib/progress";
import { useStore } from "@/lib/store";
import { formatNumber, formatSet, fromKg, type Unit } from "@/lib/units";
import { MuscleMap } from "./MuscleMap";
import { Block, ListBlock, plural, ROW, whole } from "./parts";

type Measure = "workouts" | "sets" | "volume";
const MEASURES: { value: Measure; label: string }[] = [
  { value: "workouts", label: "Workouts" },
  { value: "sets", label: "Sets" },
  { value: "volume", label: "Volume" },
];
/** A lift needs a few sessions to show a direction, so short ranges still look this far back. */
const LIFT_DAYS = 90;
const SHOWN = 5;
/** Records shown as tiles, two to a row. */
const TILES = 4;

/** The gym in full: how much, which lifts are moving, which muscles got the work, and each workout. */
export function GymDetail({
  period,
  sessions,
  records,
  overview,
  onLift,
  onWorkout,
  onTag,
}: {
  period: Period;
  sessions: ProgressSession[];
  /** Every record there has been, newest first. */
  records: RecordEvent[];
  overview: TrainingOverview;
  /** Opens one exercise's history. */
  onLift: (name: string) => void;
  /** Opens one workout's sets. */
  onWorkout: (id: string) => void;
  /** Sets the muscle of an exercise that has none. */
  onTag: (name: string) => void;
}) {
  const { today, unit, exerciseInfo, volumeOf } = useStore();
  const [measure, setMeasure] = useState<Measure>("sets");
  const [allWorkouts, setAllWorkouts] = useState(false);

  const liftDays = Math.max(period.days, LIFT_DAYS);
  const { balance, lifts } = useMemo(
    () => ({
      balance: muscleBalance(sessions, exerciseInfo, period.to, period.days),
      lifts: liftTrends(sessions, exerciseInfo, period.to, liftDays),
    }),
    [sessions, exerciseInfo, period, liftDays],
  );
  const inRange = records.filter((r) => r.date >= period.from && r.date <= period.to);

  if (!sessions.some((s) => s.set_logs.length > 0)) {
    return (
      <p className="text-callout text-ink-2">
        Log a workout and you&apos;ll see which muscles you train, how your sets add up and where your lifts are
        heading.
      </p>
    );
  }

  const value = (b: TrainingOverview["perBucket"][number]) =>
    measure === "volume" ? Math.round(fromKg(b.volumeKg, unit)) : b[measure];
  const workouts = allWorkouts ? overview.sessions : overview.sessions.slice(0, SHOWN);

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-3 rounded-[22px] bg-white/[0.07] px-2 pb-3.5 pt-3">
        <Total label={overview.workouts === 1 ? "Workout" : "Workouts"} value={whole(overview.workouts)} />
        <Total label="Lifted" value={compact(fromKg(overview.volumeKg, unit))} unit={unit} />
        <Total label={inRange.length === 1 ? "Best" : "Bests"} value={whole(inRange.length)} />
      </dl>

      <MuscleMap key={period.span} balance={balance} period={period} onTag={onTag} />

      {inRange.length > 0 ? (
        <section className="space-y-3 rounded-[24px] bg-white/[0.05] p-4" aria-label="Records">
          <HeadLink title={plural(inRange.length, "record")} href="/training/history?view=records&from=progress">
            All records
          </HeadLink>
          <ul className="grid grid-cols-2 gap-2.5">
            {inRange.slice(0, TILES).map((r) => (
              <li key={`${r.name}:${r.date}`}>
                <button
                  type="button"
                  onClick={() => onLift(r.name)}
                  aria-label={`${r.name}. Open history`}
                  className="pressable flex h-full w-full flex-col items-start gap-0.5 rounded-[18px] bg-white/[0.07] p-3.5 text-left active:bg-fill-strong"
                >
                  <Medal className="mb-1.5 size-5 text-[#ffc7b6]" aria-hidden="true" />
                  <span className="line-clamp-2 text-callout font-semibold">{r.name}</span>
                  <span className="num text-[1.375rem] leading-7">
                    {r.kind === "weight"
                      ? formatSet(r.weightKg, r.reps, unit, r.timed)
                      : `${r.reps} ${r.timed ? "s" : "reps"}`}
                  </span>
                  <span className="text-caption text-ink-2">
                    {r.date === today ? "Today" : formatShort(r.date)} ·{" "}
                    <span className="font-semibold text-[#ffc7b6]">{gainLabel(r, unit)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {inRange.length > TILES ? (
            <p className="text-caption text-ink-2">The latest {TILES}. Tap one for its history.</p>
          ) : null}
        </section>
      ) : (
        <Block title="Records">
          <p className="text-callout text-ink-2">
            None {period.phrase}. A record is a heavier top set, or more reps on a bodyweight exercise, than any workout
            before it.
          </p>
        </Block>
      )}

      {overview.sessions.length > 0 ? (
        <section className="rounded-[24px] bg-white/[0.05] p-1.5" aria-label="Workouts">
          <div className="px-2.5 pb-1 pt-2.5">
            <HeadLink title="Workouts" href="/training/history?from=progress">
              All history
            </HeadLink>
          </div>
          <ul>
            {workouts.map((s) => {
              const volume = Math.round(fromKg(volumeOf(s.set_logs, s.date), unit));
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => onWorkout(s.id)} className={ROW}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-semibold">{s.workout_name}</span>
                      <span className="num block text-caption text-ink-2">
                        {s.date === today ? "Today" : formatShort(s.date)} · {plural(s.set_logs.length, "set")}
                      </span>
                    </span>
                    {volume > 0 ? (
                      <span className="num shrink-0 text-headline">
                        {whole(volume)} <span className="text-caption text-ink-2">{unit}</span>
                      </span>
                    ) : null}
                    <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
            {overview.sessions.length > SHOWN ? (
              <li>
                <button
                  type="button"
                  onClick={() => setAllWorkouts((v) => !v)}
                  aria-expanded={allWorkouts}
                  className={cn(ROW, "text-callout font-semibold text-ink-2")}
                >
                  {allWorkouts ? "Show fewer" : `Show all ${overview.sessions.length}`}
                </button>
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}

      <Block title="What you put in">
        <Segmented label="What the bars show" options={MEASURES} value={measure} onChange={setMeasure} />
        <Bars
          key={`${period.span}:${measure}`}
          title={`${measure}, ${period.each} by ${period.each}`}
          bars={period.buckets.map((b, i) => ({ label: b.label, name: b.name, value: value(overview.perBucket[i]) }))}
          describe={(bar) =>
            bar.value === 0
              ? "None"
              : measure === "volume"
                ? `${whole(bar.value)} ${unit}`
                : plural(bar.value, measure === "sets" ? "set" : "workout")
          }
        />
        {measure === "volume" ? (
          <p className="text-caption text-ink-2">Weight × reps. Sets with no weight on them add nothing here.</p>
        ) : null}
      </Block>

      {lifts.length > 0 ? (
        <ListBlock
          title="Your lifts"
          caption={liftCaption(lifts, liftDays > LIFT_DAYS + 1 ? period.phrase : "in the last 90 days")}
        >
          {lifts.map((lift) => (
            <LiftRow key={lift.name} lift={lift} unit={unit} onOpen={() => onLift(lift.name)} />
          ))}
        </ListBlock>
      ) : null}
    </div>
  );
}

/** One number of the strip at the top. */
function Total({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="flex flex-col items-center px-1.5 text-center">
      <dt className="text-caption font-medium text-ink-2">{label}</dt>
      <dd className="num pt-0.5 text-[1.625rem] leading-7">
        {value}
        {unit ? <span className="text-caption text-ink-2"> {unit}</span> : null}
      </dd>
    </div>
  );
}

/** A block's small title with a link to the full list on the right. */
function HeadLink({ title, href, children }: { title: string; href: string; children: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h3 className="eyebrow">{title}</h3>
      <Link
        href={href}
        className="pressable -my-3 -mr-2 flex min-h-11 items-center rounded-full px-2 text-caption font-semibold text-ink-2"
      >
        {children}
      </Link>
    </div>
  );
}

/** How far a record went past the best before it: "+2.5 kg", "+1 rep". */
function gainLabel(record: RecordEvent, unit: Unit) {
  if (record.kind === "weight") return `+${formatNumber(Math.round(fromKg(record.gain, unit) * 2) / 2)} ${unit}`;
  return `+${record.gain} ${record.timed ? "s" : record.gain === 1 ? "rep" : "reps"}`;
}

/** "8,420", then "12.4k" once it no longer fits a tile. */
const compact = (n: number) => (n < 10_000 ? whole(n) : `${(n / 1000).toFixed(n < 100_000 ? 1 : 0)}k`);

/** One workout, set by set. */
export function WorkoutSets({ session, onLift }: { session: ProgressSession; onLift: (name: string) => void }) {
  const { unit, exerciseInfo, volumeOf } = useStore();
  const timed = (name: string) => exerciseInfo(name)?.timed ?? false;
  const byExercise = new Map<string, ProgressSession["set_logs"]>();
  for (const log of session.set_logs)
    byExercise.set(log.exercise_name, [...(byExercise.get(log.exercise_name) ?? []), log]);
  const volume = volumeOf(session.set_logs, session.date);
  return (
    <div className="space-y-3">
      <p className="-mt-1 text-callout text-ink-2">{formatShort(session.date)}</p>
      <div className="grid grid-cols-3 gap-2">
        <Stat label={byExercise.size === 1 ? "Exercise" : "Exercises"} value={whole(byExercise.size)} />
        <Stat label={session.set_logs.length === 1 ? "Set" : "Sets"} value={whole(session.set_logs.length)} />
        <Stat label="Volume" value={compact(fromKg(volume, unit))} unit={unit} />
      </div>
      {byExercise.size > 0 ? (
        <ListBlock title="Sets" caption="Tap an exercise for its history.">
          {[...byExercise].map(([name, logs]) => (
            <li key={name}>
              <button type="button" onClick={() => onLift(name)} className={cn(ROW, "py-2.5")}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold">{name}</span>
                  <span className="num block whitespace-pre-wrap text-callout text-ink-2">
                    {[...logs]
                      .sort((a, b) => a.set_number - b.set_number)
                      .map((l) => formatSet(l.weight_kg, l.reps, unit, timed(name), l.band))
                      .join("   ")}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ListBlock>
      ) : (
        <p className="text-callout text-ink-2">No sets were logged in this workout.</p>
      )}
    </div>
  );
}

// ── lift progress ───────────────────────────────────────────────────────

/** What the caption promises depends on what's actually in the list. */
function liftCaption(lifts: LiftTrend[], phrase: string) {
  const kinds = new Set(lifts.map((l) => l.kind));
  const parts = [
    kinds.has("weight") ? "estimated 1RM for weighted lifts" : null,
    kinds.has("reps") ? "best set of reps for bodyweight moves" : null,
    kinds.has("hold") ? "longest hold for timed ones" : null,
  ].filter((part): part is string => part !== null);
  const joined = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `Your most-trained exercises ${phrase}: ${joined}.`;
}

function LiftRow({ lift, unit, onOpen }: { lift: LiftTrend; unit: Unit; onOpen: () => void }) {
  // Weights round to the nearest half in the shown unit; reps and seconds are whole already.
  const amount = (value: number) =>
    lift.kind === "weight" ? Math.round(fromKg(Math.abs(value), unit) * 2) / 2 : Math.round(Math.abs(value));
  const label = (n: number) =>
    lift.kind === "weight"
      ? `${formatNumber(n)} ${unit}`
      : lift.kind === "hold"
        ? `${n} s`
        : `${n} ${n === 1 ? "rep" : "reps"}`;
  const change = amount(lift.change);
  const direction = lift.points.length < 2 || change === 0 ? "flat" : lift.change > 0 ? "up" : "down";
  const Icon = direction === "up" ? TrendingUp : direction === "down" ? TrendingDown : Minus;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${lift.name}. Open history`}
        className={cn(ROW, "min-h-[64px]")}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-semibold">{lift.name}</span>
          <span className="flex items-center gap-1 text-caption text-ink-2">
            <Icon className={cn("size-3.5", direction === "up" ? "text-accent" : "text-ink-3")} aria-hidden="true" />
            {lift.points.length < 2
              ? "1 session so far"
              : direction === "flat"
                ? `Level · ${lift.points.length} sessions`
                : `${direction === "up" ? "Up" : "Down"} ${label(change)} · ${lift.points.length} sessions`}
          </span>
        </span>
        <Sparkline values={lift.points.map((p) => p.value)} />
        <span className="num shrink-0 text-right text-headline font-bold leading-tight">
          {label(amount(lift.latest))}
        </span>
        <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
      </button>
    </li>
  );
}
