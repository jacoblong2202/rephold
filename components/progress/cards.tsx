"use client";

import { Plus } from "lucide-react";
import { IconButton } from "@/components/ui/Button";
import { WeightLine, weightScale } from "@/components/weight/WeightLine";
import { cn } from "@/lib/cn";
import { formatShort } from "@/lib/dates";
import type { Habit } from "@/lib/day";
import {
  caloriesOnTarget,
  percentOf,
  weightOverview,
  type DietOverview,
  type HabitOverview,
  type Period,
  type TrainingOverview,
} from "@/lib/overview";
import type { Unit } from "@/lib/units";
import { bodyWeightIn, type WeighIn } from "@/lib/weight";
import { Loading, MiniBars, plural, ProgressCard, Retry, whole, type Loaded, type MiniBar } from "./parts";

/** A big number with a quiet word after it. */
function Big({ value, unit, className }: { value: string; unit?: string; className?: string }) {
  return (
    <span className={cn("num whitespace-nowrap text-[2.125rem] leading-[2.125rem]", className)}>
      {value}
      {unit ? <span className="text-[1rem] font-medium text-ink-2"> {unit}</span> : null}
    </span>
  );
}

const QUIET = "text-[0.9375rem] leading-5 text-ink-2";

// ── gym ─────────────────────────────────────────────────────────────────

export function GymCard({
  period,
  overview,
  lastWorkout,
  onRetry,
  onOpen,
}: {
  period: Period;
  overview: Loaded<TrainingOverview>;
  /** "Today", "Wed 16 Dec", or null before the first. */
  lastWorkout: string | null;
  onRetry: () => void;
  onOpen: () => void;
}) {
  const label = overview
    ? `Gym: ${plural(overview.workouts, "workout")}, ${plural(overview.sets, "set")}, ${plural(overview.records, "record")} ${period.phrase}`
    : "Gym";
  return (
    <ProgressCard hue="train" label={label} onOpen={onOpen} className="!rounded-hero px-[22px] pb-[22px] pt-6">
      {overview === undefined ? (
        <Loading label="Loading workouts" className="h-[212px]" />
      ) : overview === null ? (
        <Retry onRetry={onRetry}>Couldn&apos;t load your workouts.</Retry>
      ) : (
        <div className="flex flex-col items-center">
          <span className="num hero-in text-[5.5rem] leading-[4.625rem]">{whole(overview.workouts)}</span>
          <span className={cn("mt-2", QUIET)}>{overview.workouts === 1 ? "workout" : "workouts"}</span>
          {overview.workouts === 0 ? (
            <p className="mt-4 text-center text-callout text-ink-2">
              {lastWorkout
                ? `None finished ${period.phrase}. Your last was ${lastWorkout}.`
                : "Finish a workout and your sets and records build up here."}
            </p>
          ) : (
            <>
              <MiniBars
                bars={overview.perBucket.map((b) => ({ value: b.sets, on: true }))}
                className="mt-[18px] h-16 w-full"
              />
              <p className="mt-4 flex justify-center gap-7 text-[0.875rem] leading-[1.375rem] text-ink-2">
                <span>
                  <span className="num text-[1.1875rem] text-ink">{whole(overview.sets)}</span>{" "}
                  {overview.sets === 1 ? "set" : "sets"}
                </span>
                <span>
                  <span className="num text-[1.1875rem] text-ink">{whole(overview.records)}</span>{" "}
                  {overview.records === 1 ? "record" : "records"}
                </span>
              </p>
            </>
          )}
        </div>
      )}
    </ProgressCard>
  );
}

// ── calories and protein ────────────────────────────────────────────────

/** Half a row: the daily average over its bars, with the target dashed across them. */
function FoodHalf({
  name,
  unit,
  measure,
  goal,
  on,
  delay,
  onOpen,
}: {
  name: string;
  unit: string;
  measure: DietOverview["calories"] | null;
  goal: number | null;
  on: (value: number) => boolean;
  delay: number;
  onOpen: () => void;
}) {
  const average = measure?.average ?? null;
  const note = !measure || average === null ? "nothing logged" : goal && measure.days > 0 ? `${measure.hit} of ${measure.days} on target` : "a day";
  return (
    <ProgressCard
      hue="food"
      label={`${name}: ${average === null ? "nothing logged" : `${whole(average)} ${unit} a day, ${note}`}`}
      onOpen={onOpen}
      delay={delay}
      className="p-[18px]"
    >
      <Big value={average === null ? "–" : whole(average)} unit={unit} />
      <span className="mt-1 text-[0.8125rem] leading-[1.125rem] text-ink-2">{note}</span>
      <MiniBars
        bars={(measure?.perBucket ?? []).map((value) => ({ value, on: on(value) }))}
        goal={average === null ? null : goal}
        color="bg-accent"
        dim="bg-accent/45"
        className="mt-3.5 h-11"
      />
    </ProgressCard>
  );
}

export function FoodCard({
  overview,
  goals,
  onRetry,
  onOpen,
}: {
  overview: Loaded<DietOverview>;
  goals: { calories: number | null; protein: number };
  onRetry: () => void;
  onOpen: () => void;
}) {
  if (overview === undefined) return <Loading label="Loading food" className="h-[136px] !rounded-card" />;
  if (overview === null) {
    return (
      <ProgressCard hue="food" label="Calories and protein" onOpen={onOpen} className="p-[18px]">
        <Retry onRetry={onRetry}>Couldn&apos;t load your food.</Retry>
      </ProgressCard>
    );
  }
  const logged = overview.loggedDays > 0;
  return (
    <div className="grid grid-cols-2 gap-3">
      <FoodHalf
        name="Calories"
        unit="kcal"
        measure={logged && overview.calories.average !== null ? overview.calories : null}
        goal={goals.calories}
        on={(v) => !goals.calories || caloriesOnTarget(v, goals.calories)}
        delay={70}
        onOpen={onOpen}
      />
      <FoodHalf
        name="Protein"
        unit="g protein"
        measure={logged ? overview.protein : null}
        goal={goals.protein}
        on={(v) => v >= goals.protein}
        delay={120}
        onOpen={onOpen}
      />
    </div>
  );
}

// ── weight ──────────────────────────────────────────────────────────────

/** "0.6 kg up", "Level", said without judging the direction. */
export function changeWords(changeKg: number, unit: Unit) {
  const change = bodyWeightIn(Math.abs(changeKg), unit);
  return change < 0.05 ? "No change" : `${change.toFixed(1)} ${unit} ${changeKg > 0 ? "up" : "down"}`;
}

export function WeightProgressCard({
  period,
  weighIns,
  goalKg,
  unit,
  today,
  onOpen,
  onLog,
}: {
  period: Period;
  weighIns: WeighIn[];
  goalKg: number | null;
  unit: Unit;
  today: string;
  onOpen: () => void;
  onLog: () => void;
}) {
  const { inside, before, changeKg } = weightOverview(weighIns, period);
  const latest = weighIns.at(-1) ?? null;
  const scale =
    inside.length > 0
      ? weightScale({ points: inside, before, goalKg, unit, from: before ? period.from : null, today })
      : null;
  const label = latest
    ? `Weight: ${bodyWeightIn(latest.weight_kg, unit).toFixed(1)} ${unit}${changeKg !== null ? `, ${changeWords(changeKg, unit).toLowerCase()}` : ""}`
    : "Weight: no weigh-ins yet";
  return (
    <ProgressCard
      hue="weight"
      label={label}
      onOpen={onOpen}
      delay={170}
      className="min-h-[104px] justify-center px-[22px] py-5"
    >
      <div className="flex flex-1 items-center gap-[22px]">
        <div className="flex shrink-0 flex-col gap-1">
          {latest ? (
            <>
              <Big value={bodyWeightIn(latest.weight_kg, unit).toFixed(1)} unit={unit} />
              <span className="text-[0.8125rem] leading-[1.125rem] text-ink-2">
                {changeKg !== null
                  ? changeWords(changeKg, unit).toLowerCase()
                  : latest.date === today
                    ? "weighed today"
                    : `on ${formatShort(latest.date)}`}
              </span>
            </>
          ) : (
            <>
              <Big value="–" unit={unit} />
              <span className="text-[0.8125rem] leading-[1.125rem] text-ink-2">no weigh-ins yet</span>
            </>
          )}
        </div>
        <div className="relative h-14 min-w-0 flex-1">
          {scale ? <WeightLine points={inside} before={before} scale={scale} picked={inside.length - 1} bare /> : null}
        </div>
        <span className="pointer-events-auto shrink-0">
          <IconButton label="Log your weight" onClick={onLog}>
            <Plus className="size-[21px]" strokeWidth={1.9} aria-hidden="true" />
          </IconButton>
        </span>
      </div>
    </ProgressCard>
  );
}

// ── habits ──────────────────────────────────────────────────────────────

/** How much of what was due got done in each bar of the range. */
function habitBars(overview: HabitOverview, period: Period): MiniBar[] {
  return period.buckets.map((b) => {
    let done = 0;
    let due = 0;
    for (const [date, tally] of overview.byDate) {
      if (date >= b.from && date <= b.to) {
        done += tally.done;
        due += tally.due;
      }
    }
    return { value: due > 0 ? Math.max(done / due, 0.001) : 0, on: due > 0 && done >= due };
  });
}

export function HabitsCard({
  period,
  habits,
  overview,
  onRetry,
  onOpen,
}: {
  period: Period;
  habits: Habit[];
  overview: Loaded<HabitOverview>;
  onRetry: () => void;
  onOpen: () => void;
}) {
  const label = overview ? `Habits: ${overview.done} of ${plural(overview.due, "tick")} done ${period.phrase}` : "Habits";
  return (
    <ProgressCard
      hue="habit"
      label={label}
      onOpen={onOpen}
      delay={220}
      className="min-h-[104px] justify-center px-[22px] py-5"
    >
      {habits.length === 0 ? (
        <p className="text-callout text-ink-2">Add a habit on the Habits tab and its days fill in here.</p>
      ) : overview === undefined ? (
        <Loading label="Loading habits" className="h-16" />
      ) : overview === null ? (
        <Retry onRetry={onRetry}>Couldn&apos;t load your habits.</Retry>
      ) : (
        <div className="flex flex-1 items-center gap-[22px]">
          <div className="flex shrink-0 flex-col gap-1">
            <Big value={overview.due === 0 ? "–" : `${percentOf(overview)}`} unit={overview.due === 0 ? undefined : "%"} />
            <span className="text-[0.8125rem] leading-[1.125rem] text-ink-2">
              {overview.due === 0 ? "nothing due" : `${plural(overview.fullDays, "full day")}`}
            </span>
          </div>
          <MiniBars bars={habitBars(overview, period)} dim="bg-accent/45" className="h-14 min-w-0 flex-1" />
        </div>
      )}
    </ProgressCard>
  );
}
