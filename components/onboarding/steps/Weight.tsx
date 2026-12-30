"use client";

import { motion } from "framer-motion";
import { Segmented } from "@/components/ui/controls";
import { cn } from "@/lib/cn";
import { haptic } from "@/lib/haptics";
import {
  ADULT_AGE,
  ageOf,
  bodyOf,
  goalDateLabel,
  goalBounds,
  heightCmOf,
  heightInInches,
  openingNumbers,
  paceLabel,
  RULERS,
  setsGoalWeight,
  settledGoalKg,
  targetsOf,
  weightKgOf,
  weightLabel,
  type Answers,
} from "@/lib/onboarding";
import { CALORIE_FLOOR, cmToFeet, PACES, planTargets, type Pace, type Sex } from "@/lib/targets";
import { formatNumber, type Unit } from "@/lib/units";
import { bodyWeightIn, bodyWeightToKg } from "@/lib/weight";
import { OutcomeChart } from "../OutcomeChart";
import { CountUp, EASE, Heading, Rise, useBeats } from "../parts";
import { Ruler } from "../Ruler";
import type { StepProps } from "./Intro";

const SEXES: { value: Sex; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];
const UNITS: { value: Unit; label: string }[] = [
  { value: "kg", label: "kg, cm" },
  { value: "lb", label: "lb, ft" },
];
const PACE_NAME: Record<Pace, string> = { steady: "Easy", standard: "Steady", fast: "Fast" };
/** A long mark every 5 kg or 10 lb, a middling one every 1 kg or 5 lb. */
const WEIGHT_MARKS: Record<Unit, { step: number; major: number; mid: number }> = {
  kg: { step: 0.5, major: 10, mid: 2 },
  lb: { step: 1, major: 10, mid: 5 },
};

/** Typed values follow the unit when it changes, so nobody types their weight twice. */
function inUnit(a: Answers, unit: Unit): Partial<Answers> {
  if (unit === a.unit) return {};
  // The goal is forgotten so it is offered again as a round number in the new unit.
  const patch: Partial<Answers> = { unit, goalKg: null };
  const kg = weightKgOf(a);
  if (kg !== null) patch.weight = String(bodyWeightIn(kg, unit));
  const cm = heightCmOf(a);
  if (cm !== null) {
    if (unit === "lb") {
      const { feet, inches } = cmToFeet(cm);
      patch.feet = String(feet);
      patch.inches = String(inches);
    } else {
      patch.heightCm = String(cm);
    }
  }
  return patch;
}

/** Age first, with the one other thing the calorie sum can't do without. */
export function AboutStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="How old are you?" />
      <Rise index={1} className="py-2">
        <Ruler
          label="Age in years"
          start={openingNumbers(answers).age}
          {...RULERS.age}
          step={1}
          gap={16}
          format={String}
          onChange={(age) => set({ age: String(age) })}
        />
      </Rise>
      <Rise index={3}>
        <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Sex">
          {SEXES.map((s) => {
            const on = answers.sex === s.value;
            return (
              <motion.button
                key={s.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  if (!on) haptic("medium");
                  set({ sex: s.value });
                }}
                initial={false}
                animate={{ scale: on ? [1, 0.95, 1.03, 1] : 1 }}
                transition={{ duration: 0.32, ease: EASE }}
                className={cn(
                  "min-h-[62px] rounded-tile border text-headline font-semibold transition-colors duration-200",
                  on ? "border-accent bg-accent-dim text-ink" : "border-line bg-fill text-ink-2",
                )}
              >
                {s.label}
              </motion.button>
            );
          })}
        </div>
        <p className="pt-3 text-center text-caption text-ink-3">Only used to work out your calories.</p>
      </Rise>
    </>
  );
}

function UnitSwitch({ answers, set }: StepProps) {
  return (
    <div className="mx-auto w-[220px]">
      <Segmented label="Units" options={UNITS} value={answers.unit} onChange={(unit) => set(inUnit(answers, unit))} />
    </div>
  );
}

const feet = (inches: number) => `${Math.floor(inches / 12)}′${inches % 12}″`;

export function HeightStep({ answers, set }: StepProps) {
  const open = openingNumbers(answers);
  const metric = answers.unit === "kg";
  return (
    <>
      <Heading title="How tall are you?" />
      <UnitSwitch answers={answers} set={set} />
      <Rise index={1} className="py-2">
        {metric ? (
          <Ruler
            key="cm"
            label="Height in centimetres"
            start={open.cm}
            {...RULERS.cm}
            step={1}
            unit="cm"
            format={String}
            onChange={(cm) => set({ heightCm: String(Math.round(cm)) })}
          />
        ) : (
          <Ruler
            key="ft"
            label="Height in feet and inches"
            start={open.inches}
            {...RULERS.inches}
            step={1}
            gap={18}
            major={12}
            mid={6}
            format={feet}
            mark={(inches) => `${inches / 12}′`}
            typed={false}
            onChange={(inches) => set(heightInInches(inches))}
          />
        )}
      </Rise>
    </>
  );
}

export function WeightStep({ answers, set }: StepProps) {
  const unit = answers.unit;
  return (
    <>
      <Heading title="What do you weigh today?" body="Slide it. This is only where you start." />
      <UnitSwitch answers={answers} set={set} />
      <Rise index={1} className="py-2">
        <Ruler
          key={unit}
          label="Weight today"
          start={openingNumbers(answers).weight}
          {...RULERS[unit]}
          {...WEIGHT_MARKS[unit]}
          unit={unit}
          format={formatNumber}
          onChange={(weight) => set({ weight: String(weight) })}
        />
      </Rise>
    </>
  );
}

export function GoalWeightStep({ answers, set, today }: StepProps & { today: string }) {
  const body = bodyOf(answers);
  if (!body) return null;

  const unit = answers.unit;
  const { min, max, atHealthyFloor } = goalBounds(body, unit);
  const goalKg = settledGoalKg(answers, body);
  const shown = bodyWeightIn(goalKg, unit);
  const change = Math.round((shown - bodyWeightIn(body.weightKg, unit)) * 10) / 10;
  const chosen = planTargets({ body, goalKg, pace: answers.pace, trainingDays: answers.days.length, today });
  const holding = chosen.direction === "hold";

  return (
    <>
      <Heading title="What do you want to weigh?" />
      <Rise index={1} className="py-2">
        <Ruler
          key={unit}
          label="Goal weight"
          start={shown}
          min={min}
          max={Math.max(shown, Math.min(max, RULERS[unit].max))}
          {...WEIGHT_MARKS[unit]}
          unit={unit}
          format={formatNumber}
          accent
          onChange={(next) => set({ goalKg: bodyWeightToKg(next, unit) })}
        />
      </Rise>

      <Rise index={3} className="space-y-4 text-center">
        {shown <= min && atHealthyFloor ? (
          <p className="text-callout text-ink-2">That&apos;s the lowest healthy weight for your height.</p>
        ) : null}
        {holding ? (
          <p className="text-body text-ink-2">That&apos;s where you are now. We&apos;ll keep you there.</p>
        ) : (
          <>
            <Segmented
              label="Pace"
              options={PACES.map((value) => ({ value, label: PACE_NAME[value] }))}
              value={answers.pace}
              onChange={(pace) => set({ pace })}
            />
            <div aria-live="polite">
              <p className="text-title2 font-bold">
                {chosen.goalDate ? (
                  <>
                    <span className="num">{`${change > 0 ? "+" : "−"}${Math.abs(change)} ${unit}`}</span> by{" "}
                    {goalDateLabel(chosen.goalDate, today)}
                  </>
                ) : (
                  "No safe date for this one"
                )}
              </p>
              <p className="pt-1 text-callout text-ink-2">
                {chosen.limited === "floor"
                  ? `Slowed down so you never eat under ${CALORIE_FLOOR[body.sex].toLocaleString("en-GB")} kcal.`
                  : chosen.limited === "rate"
                    ? "Slowed down so you keep your muscle."
                    : paceLabel(chosen.weeklyKg, unit)}
              </p>
            </div>
          </>
        )}
      </Rise>
    </>
  );
}

/** The main moment: a date, and the daily numbers that get there. */
export function NumbersStep({ answers, today }: StepProps & { today: string }) {
  useBeats([0.2, 0.35, 0.5, 0.65, 0.8, 1], "selection", "success");
  const body = bodyOf(answers);
  const targets = targetsOf(answers, today);
  if (!body || !targets) return null;

  const unit = answers.unit;
  const goalKg = setsGoalWeight(answers) ? answers.goalKg : null;
  const dated = targets.goalDate !== null && goalKg !== null;
  const young = (ageOf(answers) ?? ADULT_AGE) < ADULT_AGE;

  return (
    <>
      {dated ? (
        <Heading
          eyebrow="Your numbers for the 90"
          title={
            <>
              <span className="num block text-[5.5rem] font-bold leading-[0.9]">{weightLabel(goalKg, unit)}</span>
              <span className="block pt-4 text-title2 font-semibold text-ink-2">
                by {goalDateLabel(targets.goalDate!, today)}
              </span>
            </>
          }
        />
      ) : (
        <Heading
          eyebrow="Your numbers for the 90"
          title={`Hold at ${weightLabel(body.weightKg, unit)}.`}
          body={
            young
              ? `Under ${ADULT_AGE}, we keep your weight steady while you train.`
              : "Eat this. Train. Stay here."
          }
        />
      )}

      {dated ? (
        <section className="material px-4 pb-4 pt-3">
          <OutcomeChart startKg={body.weightKg} goalKg={goalKg} goalDate={targets.goalDate!} today={today} unit={unit} />
        </section>
      ) : null}

      <section className="material p-4" aria-label="Your daily targets">
        <h2 className="eyebrow">Every day of the 90</h2>
        <div className="flex items-end justify-between gap-3 pt-2">
          <p>
            <CountUp value={targets.calories} className="num block text-display font-bold" />
            <span className="block pt-1 text-caption text-ink-2">kcal</span>
          </p>
          <p className="text-right">
            <span className="num block text-display font-bold">
              <CountUp value={targets.protein} /> g
            </span>
            <span className="block pt-1 text-caption text-ink-2">protein</span>
          </p>
        </div>
        <p className="mt-3 border-t border-line pt-3 text-callout text-ink-2">
          <span className="num font-semibold text-ink">{targets.carbs} g</span> carbs ·{" "}
          <span className="num font-semibold text-ink">{targets.fat} g</span> fat
        </p>
      </section>

      <p className="px-1 text-center text-headline font-semibold">Pizza&apos;s allowed. Just make it fit.</p>

      <p className="px-1 text-center text-caption text-ink-3">
        {targets.limited === "floor"
          ? `Slowed down so you never eat under ${CALORIE_FLOOR[body.sex].toLocaleString("en-GB")} kcal. `
          : null}
        {targets.limited === "rate" ? "Slowed down so you keep your muscle. " : null}
        {!dated && targets.direction !== "hold" ? "You're already at the safe minimum, so there's no date for this goal. " : null}
        An estimate. Your weigh-ins sharpen it.
      </p>
    </>
  );
}
