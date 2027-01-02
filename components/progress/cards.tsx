"use client";

import { Plus } from "@/components/ui/icons";
import { IconButton } from "@/components/ui/Button";
import { WeightLine, weightScale } from "@/components/weight/WeightLine";
import { cn } from "@/lib/cn";
import { formatShort } from "@/lib/dates";
import {
  caloriesOnTarget,
  weightOverview,
  type DietOverview,
  type Period,
  type TrainingOverview,
} from "@/lib/overview";
import type { Unit } from "@/lib/units";
import { bodyWeightIn, type WeighIn } from "@/lib/weight";
import { Loading, MiniBars, plural, ProgressCard, Retry, whole, type Loaded } from "./parts";

/** A big number with a quiet word after it. */
function Big({ value, unit, className }: { value: string; unit?: string; className?: string }) {
  return (
    <span className={cn("num whitespace-nowrap text-[2.125rem] leading-[2.125rem]", className)}>
      {value}
      {unit ? <span className="text-[1rem] font-medium text-ink-2"> {unit}</span> : null}
    </span>
  );
}

const NOTE = "mt-1 truncate text-[0.8125rem] leading-[1.125rem] text-ink-2";

// ── gym ─────────────────────────────────────────────────────────────────

/** Half a row, beside Running: the workouts finished in the range, over the sets in each stretch of it. */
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
    <ProgressCard hue="train" label={label} onOpen={onOpen} className="h-full p-[18px]">
      {overview === undefined ? (
        <Loading label="Loading workouts" className="h-[100px]" />
      ) : overview === null ? (
        <Retry onRetry={onRetry}>Couldn&apos;t load your workouts.</Retry>
      ) : (
        <>
          <Big value={whole(overview.workouts)} unit={overview.workouts === 1 ? "workout" : "workouts"} className="hero-in" />
          <span className={NOTE}>
            {overview.workouts > 0
              ? `${plural(overview.sets, "set")} · ${plural(overview.records, "record")}`
              : lastWorkout
                ? `last was ${lastWorkout}`
                : "none finished yet"}
          </span>
          <MiniBars bars={overview.perBucket.map((b) => ({ value: b.sets, on: true }))} className="mt-3.5 h-11" />
        </>
      )}
    </ProgressCard>
  );
}

// ── calories and protein ────────────────────────────────────────────────

/** Half of the food card: the daily average over its bars, with the target dashed across them. */
function FoodHalf({
  unit,
  measure,
  goal,
  on,
}: {
  unit: string;
  measure: DietOverview["calories"] | null;
  goal: number | null;
  on: (value: number) => boolean;
}) {
  const average = measure?.average ?? null;
  return (
    <div className="flex min-w-0 flex-col">
      <Big value={average === null ? "–" : whole(average)} unit={unit} />
      <span className={NOTE}>{foodNote(measure, goal)}</span>
      <MiniBars
        bars={(measure?.perBucket ?? []).map((value) => ({ value, on: on(value) }))}
        goal={average === null ? null : goal}
        color="bg-accent"
        dim="bg-accent/45"
        className="mt-3.5 h-11"
      />
    </div>
  );
}

function foodNote(measure: DietOverview["calories"] | null, goal: number | null) {
  if (!measure || measure.average === null) return "nothing logged";
  return goal && measure.days > 0 ? `${measure.hit} of ${measure.days} on target` : "a day";
}

/** Calories and protein in one card across the page, a graph each: both open the same detail. */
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
  const calories = logged && overview.calories.average !== null ? overview.calories : null;
  const protein = logged ? overview.protein : null;
  const said = (name: string, unit: string, measure: DietOverview["calories"] | null, goal: number | null) =>
    `${name}: ${!measure || measure.average === null ? "nothing logged" : `${whole(measure.average)} ${unit} a day, ${foodNote(measure, goal)}`}`;
  return (
    <ProgressCard
      hue="food"
      label={`${said("Calories", "kcal", calories, goals.calories)}. ${said("Protein", "grams", protein, goals.protein)}`}
      onOpen={onOpen}
      delay={100}
      className="p-[18px]"
    >
      <div className="grid grid-cols-2 gap-6">
        <FoodHalf unit="kcal" measure={calories} goal={goals.calories} on={(v) => !goals.calories || caloriesOnTarget(v, goals.calories)} />
        <FoodHalf unit="g protein" measure={protein} goal={goals.protein} on={(v) => v >= goals.protein} />
      </div>
    </ProgressCard>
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
