"use client";

import { ChevronRight, History, Minus, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Segmented } from "@/components/ui/controls";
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
  const { today, unit, exerciseInfo } = useStore();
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
      <MuscleMap key={period.span} balance={balance} period={period} onTag={onTag} />

      <div className="grid grid-cols-3 gap-2 pt-3">
        <Stat label={overview.workouts === 1 ? "Workout" : "Workouts"} value={whole(overview.workouts)} />
        <Stat label={overview.sets === 1 ? "Set" : "Sets"} value={whole(overview.sets)} />
        <Stat label="Volume" value={compact(fromKg(overview.volumeKg, unit))} unit={unit} />
      </div>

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

      {inRange.length > 0 ? (
        <ListBlock title={plural(inRange.length, "record")} caption="Your best yet, beaten. Tap one for its history.">
          {inRange.slice(0, SHOWN).map((r) => (
            <li key={`${r.name}:${r.date}`}>
              <button type="button" onClick={() => onLift(r.name)} className={ROW}>
                <Trophy className="size-5 shrink-0 text-accent" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold">{r.name}</span>
                  <span className="block text-caption text-ink-2">
                    {r.date === today ? "Today" : formatShort(r.date)}
                  </span>
                </span>
                <span className="num shrink-0 text-headline font-bold">
                  {r.kind === "weight"
                    ? formatSet(r.weightKg, r.reps, unit, r.timed)
                    : `${r.reps} ${r.timed ? "s" : "reps"}`}
                </span>
                <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ListBlock>
      ) : (
        <Block title="Records">
          <p className="text-callout text-ink-2">
            None {period.phrase}. A record is a heavier top set, or more reps on a bodyweight exercise, than any workout
            before it.
          </p>
        </Block>
      )}

      {overview.sessions.length > 0 ? (
        <ListBlock title="Workouts" caption="Tap one for every set.">
          {workouts.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => onWorkout(s.id)} className={ROW}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold">{s.workout_name}</span>
                  <span className="block text-caption text-ink-2">
                    {s.date === today ? "Today" : formatShort(s.date)}
                  </span>
                </span>
                <span className="num shrink-0 text-callout text-ink-2">{plural(s.set_logs.length, "set")}</span>
                <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
              </button>
            </li>
          ))}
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
        </ListBlock>
      ) : null}

      <ul className="rounded-[24px] bg-white/[0.05] p-1.5">
        {(
          [
            ["/training/history?from=progress", "All workout history", History],
            ["/training/history?view=records&from=progress", "All personal records", Trophy],
          ] as const
        ).map(([href, label, Icon]) => (
          <li key={href}>
            <Link href={href} className={ROW}>
              <Icon className="size-5 text-ink-2" aria-hidden="true" />
              <span className="flex-1 text-body font-semibold">{label}</span>
              <ChevronRight className="size-5 text-ink-3" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "8,420", then "12.4k" once it no longer fits a tile. */
const compact = (n: number) => (n < 10_000 ? whole(n) : `${(n / 1000).toFixed(n < 100_000 ? 1 : 0)}k`);

/** One workout, set by set. */
export function WorkoutSets({ session, onLift }: { session: ProgressSession; onLift: (name: string) => void }) {
  const { unit, exerciseInfo } = useStore();
  const timed = (name: string) => exerciseInfo(name)?.timed ?? false;
  const byExercise = new Map<string, ProgressSession["set_logs"]>();
  for (const log of session.set_logs)
    byExercise.set(log.exercise_name, [...(byExercise.get(log.exercise_name) ?? []), log]);
  const volume = session.set_logs.reduce(
    (sum, l) => sum + (timed(l.exercise_name) ? 0 : l.reps * Number(l.weight_kg)),
    0,
  );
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

function Sparkline({ values }: { values: number[] }) {
  const w = 52;
  const h = 28;
  const pad = 4;
  const shown = values.slice(-10);
  if (shown.length < 2) return null;
  const min = Math.min(...shown);
  const max = Math.max(...shown);
  const xy = shown.map((v, i) => [
    pad + (i / (shown.length - 1)) * (w - pad * 2),
    max === min ? h / 2 : h - pad - ((v - min) / (max - min)) * (h - pad * 2),
  ]);
  const [endX, endY] = xy[xy.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0" aria-hidden="true">
      <polyline
        points={xy.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}
        fill="none"
        stroke="rgb(244 246 248 / 0.56)"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={endX} cy={endY} r={3.5} fill="var(--color-accent)" stroke="var(--color-sheet)" strokeWidth={2} />
    </svg>
  );
}
