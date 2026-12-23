"use client";

import { AnimatePresence } from "framer-motion";
import { GrowRow, RollingNumber } from "@/components/ui/motion";
import { Minus, Plus, Scale, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/controls";
import { EmptyState, ErrorState, Screen, SectionLabel, Skeleton, SubHeader } from "@/components/ui/primitives";
import { inHue, tint } from "@/lib/habitLook";
import { haptic } from "@/lib/haptics";
import { goalDateLabel } from "@/lib/onboarding";
import { useStore } from "@/lib/store";
import {
  bodyWeightIn,
  bodyWeightToKg,
  comparison,
  formatBodyWeight,
  GOAL_STEP,
  goalOutlook,
  movedGoalDate,
  TREND_MIN_SPAN,
  rangeStart,
  WEIGHT_LIMITS,
  type WeighIn,
  type WeightRange,
} from "@/lib/weight";
import { formatDay, TrendChart } from "./TrendChart";
import { WeightLogSheet } from "./WeightLogSheet";

const RANGES: { value: WeightRange; label: string }[] = [
  { value: "7d", label: "7D" },
  { value: "30d", label: "30D" },
  { value: "3m", label: "3M" },
  { value: "all", label: "All" },
];

export function WeightScreen() {
  const from = useSearchParams().get("from");
  const backHref = from === "today" ? "/" : from === "diet" ? "/diet" : "/progress?open=weight";
  const { status, data, today, unit, reload, deleteWeight, updateProfile } = useStore();
  const [logging, setLogging] = useState(false);
  const [range, setRange] = useState<WeightRange>("30d");
  const [shown, setShown] = useState(20);

  if (status === "error") {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Body weight" backHref={backHref} />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }
  if (status === "loading" || !data || !today) {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Body weight" backHref={backHref} />
        <div role="status" aria-label="Loading body weight" className="space-y-3">
          <Skeleton className="h-[132px] w-full !rounded-card" />
          <Skeleton className="h-[280px] w-full !rounded-card" />
        </div>
      </Screen>
    );
  }

  const weighIns: WeighIn[] = data.bodyWeights.map((w) => ({ ...w, weight_kg: Number(w.weight_kg) }));
  const latest = weighIns[weighIns.length - 1];
  const goalKg = data.profile.goal_weight_kg === null ? null : Number(data.profile.goal_weight_kg);
  const header = (
    <SubHeader
      title="Body weight"
      backHref={backHref}
      trailing={
        latest ? (
          <Button size="sm" variant="primary" onClick={() => setLogging(true)}>
            Log
          </Button>
        ) : null
      }
    />
  );

  if (!latest) {
    return (
      <Screen tabbed={false}>
        {header}
        <EmptyState
          icon={<Scale className="size-6" aria-hidden="true" />}
          title="Log your first weigh-in"
          body="Weigh in whenever suits you. The same time of day each time gives the steadiest trend."
          action={
            <Button variant="primary" onClick={() => setLogging(true)}>
              Log weight
            </Button>
          }
        />
        <WeightLogSheet open={logging} onClose={() => setLogging(false)} />
      </Screen>
    );
  }

  const compared = comparison(weighIns);
  const delta = compared ? bodyWeightIn(latest.weight_kg, unit) - bodyWeightIn(compared.from.weight_kg, unit) : 0;
  const outlook = goalKg === null ? null : goalOutlook(weighIns, goalKg, data.profile.goal_date, today);
  const toGoal = goalKg === null ? null : bodyWeightIn(goalKg, unit) - bodyWeightIn(latest.weight_kg, unit);
  const start = rangeStart(range, today);
  const inRange = start ? weighIns.filter((w) => w.date >= start) : weighIns;
  const beforeRange = start ? (weighIns.filter((w) => w.date < start).at(-1) ?? null) : null;
  const history = [...weighIns].reverse();

  const setGoal = (value: number | null) => {
    haptic("selection");
    const next = value === null ? null : bodyWeightToKg(value, unit);
    void updateProfile({
      goal_weight_kg: next,
      // The date belonged to the old goal, so it moves with it at the same pace.
      goal_date:
        next === null || goalKg === null ? null : movedGoalDate(weighIns, goalKg, next, data.profile.goal_date, today),
    });
  };
  const limits = WEIGHT_LIMITS[unit];
  const goalShown = goalKg === null ? null : bodyWeightIn(goalKg, unit);
  const stepGoal = (direction: 1 | -1) => {
    if (goalShown === null) return;
    const next = Math.round((goalShown + direction * GOAL_STEP[unit]) * 10) / 10;
    setGoal(Math.min(limits.max, Math.max(limits.min, next)));
  };
  const stepButton =
    "pressable grid size-12 shrink-0 place-items-center rounded-full border border-line bg-fill-strong text-ink disabled:opacity-40";

  return (
    <Screen tabbed={false}>
      {header}

      <section className="material tint p-5" style={tint("weight")} aria-label="Latest weigh-in">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-callout font-medium text-ink-2">Latest</h2>
            <p className="flex items-baseline gap-1.5 pt-1">
              <RollingNumber
                value={bodyWeightIn(latest.weight_kg, unit)}
                decimals={1}
                className="num text-display font-bold leading-none"
              />
              <span className="text-headline font-semibold text-ink-2">{unit}</span>
            </p>
          </div>
          {goalKg !== null ? (
            <p className="pt-1 text-right">
              <span className="num block text-headline font-bold">{formatBodyWeight(goalKg, unit)}</span>
              <span className="block text-caption text-ink-2">goal</span>
            </p>
          ) : null}
        </div>
        <p className="pt-3 text-callout text-ink-2">
          {latest.date === today ? "Today" : formatDay(latest.date, today)}
        </p>
        {compared ? (
          <p className="text-callout text-ink-2">
            {Math.abs(delta) < 0.05
              ? "Level with"
              : `${Math.abs(delta).toFixed(1)} ${unit} ${delta > 0 ? "higher than" : "lower than"}`}{" "}
            {compared.monthAgo
              ? `your weigh-in on ${formatDay(compared.from.date, today)}`
              : `your first weigh-in on ${formatDay(compared.from.date, today)}`}
            .
          </p>
        ) : null}
        {toGoal !== null ? (
          <p className="text-callout text-ink-2">
            {outlook?.reached
              ? "You've reached your goal weight."
              : `${Math.abs(toGoal).toFixed(1)} ${unit} to your goal.`}
          </p>
        ) : null}
        {outlook && !outlook.reached ? (
          <p className="text-callout text-ink-2">
            {outlook.date?.from === "trend"
              ? `At the rate of your recent weigh-ins, you'd get there around ${goalDateLabel(outlook.date.on, today)}.`
              : outlook.date
                ? `Planned for ${goalDateLabel(outlook.date.on, today)}. Three weigh-ins over ${TREND_MIN_SPAN} days or more and the date follows your own trend.`
                : `Three weigh-ins over ${TREND_MIN_SPAN} days or more, heading towards your goal, give it a date.`}
          </p>
        ) : null}
      </section>

      <section className="material p-4" style={inHue("weight")} aria-label="Trend">
        <h2 className="pb-3 text-headline font-semibold">Trend</h2>
        <Segmented label="Trend range" options={RANGES} value={range} onChange={setRange} />
        <div className="pt-3">
          <TrendChart
            key={range}
            points={inRange}
            before={beforeRange}
            goalKg={goalKg}
            unit={unit}
            today={today}
            from={start}
          />
        </div>
      </section>

      <section className="material p-4" style={inHue("weight")} aria-label="Goal weight">
        {goalShown === null ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-headline font-semibold">Goal weight</h2>
              <p className="text-callout text-ink-2">Optional. Shows how far there is to go.</p>
            </div>
            <Button
              size="sm"
              className="shrink-0"
              onClick={() =>
                setGoal(Math.round(bodyWeightIn(latest.weight_kg, unit) / GOAL_STEP[unit]) * GOAL_STEP[unit])
              }
            >
              Set a goal
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-headline font-semibold">Goal weight</h2>
              <button
                type="button"
                onClick={() => setGoal(null)}
                className="pressable -mr-2 inline-flex min-h-11 items-center px-2 text-callout font-semibold text-ink-2"
              >
                Clear
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 pt-1" role="group" aria-label="Goal weight">
              <button
                type="button"
                className={stepButton}
                onClick={() => stepGoal(-1)}
                disabled={goalShown <= limits.min}
                aria-label={`Lower the goal by ${GOAL_STEP[unit]} ${unit}`}
              >
                <Minus className="size-5" aria-hidden="true" />
              </button>
              <p className="flex items-baseline gap-1.5" aria-live="polite">
                <span className="num text-title1 font-bold">
                  <span key={goalShown} className="step-in">
                    {goalShown.toFixed(1)}
                  </span>
                </span>
                <span className="text-callout font-medium text-ink-2">{unit}</span>
              </p>
              <button
                type="button"
                className={stepButton}
                onClick={() => stepGoal(1)}
                disabled={goalShown >= limits.max}
                aria-label={`Raise the goal by ${GOAL_STEP[unit]} ${unit}`}
              >
                <Plus className="size-5" aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </section>

      <SectionLabel>History</SectionLabel>
      <ul className="material divide-y divide-line pl-4 pr-1.5">
        <AnimatePresence initial={false}>
          {history.slice(0, shown).map((w) => (
            <GrowRow key={w.id} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate text-body text-ink-2">
                {w.date === today ? "Today" : formatDay(w.date, today)}
              </span>
              <span className="num shrink-0 text-headline font-bold">{formatBodyWeight(w.weight_kg, unit)}</span>
              <button
                type="button"
                onClick={() => deleteWeight(w.id)}
                aria-label={`Remove the weigh-in from ${formatDay(w.date, today)}`}
                className="pressable my-1.5 grid size-11 shrink-0 place-items-center rounded-full text-ink-3"
              >
                <Trash2 className="size-[18px]" aria-hidden="true" />
              </button>
            </GrowRow>
          ))}
        </AnimatePresence>
      </ul>
      {history.length > shown ? (
        <Button variant="ghost" className="w-full" onClick={() => setShown((n) => n + 40)}>
          Show older weigh-ins
        </Button>
      ) : null}

      <WeightLogSheet open={logging} onClose={() => setLogging(false)} />
    </Screen>
  );
}
