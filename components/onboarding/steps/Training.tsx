"use client";

import { motion } from "framer-motion";
import { Chip, Segmented } from "@/components/ui/controls";
import { cn } from "@/lib/cn";
import { WEEK_ORDER, WEEKDAY_LETTER, WEEKDAY_LONG } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import { planAnswersOf } from "@/lib/onboarding";
import {
  buildPlan,
  estimateMinutes,
  KIT,
  KIT_PRESETS,
  MAX_DAYS,
  sameKit,
  type Kit,
  type Minutes,
} from "@/lib/planBuilder";
import { Block, CountUp, EASE, Heading, Rise, useBeats } from "../parts";
import type { StepProps } from "./Intro";

const LENGTHS: { value: `${Minutes}`; label: string }[] = [
  { value: "30", label: "30 min" },
  { value: "45", label: "45 min" },
  { value: "60", label: "60 min" },
  { value: "75", label: "75 min" },
];

export function DaysStep({ answers, set }: StepProps) {
  const count = answers.days.length;
  const full = count >= MAX_DAYS;
  return (
    <>
      <Heading title="Which days can you actually train?" />
      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Training days">
        {WEEK_ORDER.map((d, i) => {
          const on = answers.days.includes(d);
          return (
            <Rise key={d} index={i}>
              <motion.button
                type="button"
                aria-pressed={on}
                aria-label={WEEKDAY_LONG[d]}
                disabled={!on && full}
                onClick={() => {
                  haptic(on ? "selection" : "medium");
                  set({ days: on ? answers.days.filter((x) => x !== d) : [...answers.days, d] });
                }}
                initial={false}
                animate={{ scale: on ? [1, 0.88, 1.1, 1] : 1 }}
                transition={{ duration: 0.34, ease: EASE }}
                className={cn(
                  "grid aspect-square min-h-11 w-full place-items-center rounded-full border text-body font-bold transition-colors duration-200 disabled:opacity-40",
                  on ? "border-accent bg-accent text-on-accent" : "border-line bg-fill text-ink-2",
                )}
              >
                {WEEKDAY_LETTER[d]}
              </motion.button>
            </Rise>
          );
        })}
      </div>

      <Rise index={5}>
        <section className="material px-5 pb-5 pt-6 text-center" aria-live="polite">
          <CountUp
            value={count * 52}
            from={count * 52}
            className={cn("num block text-[7rem] font-bold leading-[0.85]", count > 0 ? "text-accent" : "text-ink-3")}
          />
          <p className="pt-3 text-headline font-semibold">workouts this year</p>
          <YearGrid days={answers.days} />
          <p className="pt-4 text-callout text-ink-2">
            {count === 0 ? "Pick a day to start" : `${count} ${count === 1 ? "day" : "days"} a week · ${splitOf(count)}`}
          </p>
        </section>
      </Rise>
    </>
  );
}

const splitOf = (days: number) => (days <= 3 ? "full body" : days === 4 ? "upper and lower" : "push, pull, legs");

const dots = (colour: string) => ({
  backgroundImage: `radial-gradient(circle, ${colour} 0 1.9px, transparent 2.2px)`,
  backgroundSize: `${100 / 52}% 100%`,
});

/** The year ahead as dots, a row for each weekday. Choosing a day runs a line of light through it. */
function YearGrid({ days }: { days: number[] }) {
  return (
    <div className="space-y-[3px] pt-5" aria-hidden="true">
      {WEEK_ORDER.map((d) => (
        <div key={d} className="relative h-[5px]" style={dots("rgb(255 255 255 / 0.16)")}>
          <motion.div
            className="absolute inset-0"
            style={dots("var(--color-accent)")}
            initial={{ clipPath: "inset(0 100% 0 0)" }}
            animate={{ clipPath: days.includes(d) ? "inset(0 0% 0 0)" : "inset(0 100% 0 0)" }}
            transition={{ duration: 0.6, ease: EASE }}
          />
        </div>
      ))}
    </div>
  );
}

export function KitStep({ answers, set }: StepProps) {
  const toggle = (k: Kit) => set({ kit: answers.kit.includes(k) ? answers.kit.filter((x) => x !== k) : [...answers.kit, k] });
  return (
    <>
      <Heading title="What have you got to work with?" />
      <div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Quick picks">
          {KIT_PRESETS.map((p) => (
            <Chip key={p.label} selected={sameKit(answers.kit, p.kit)} onClick={() => set({ kit: p.kit })}>
              {p.label}
            </Chip>
          ))}
        </div>
        <div className="my-4 border-t border-line" />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Equipment">
          {KIT.map((k) => (
            <Chip key={k.value} selected={answers.kit.includes(k.value)} onClick={() => toggle(k.value)}>
              {k.label}
            </Chip>
          ))}
        </div>
      </div>
      <Block title="How long have you got?">
        <Segmented
          label="Session length"
          options={LENGTHS}
          value={String(answers.minutes) as `${Minutes}`}
          onChange={(v) => set({ minutes: Number(v) as Minutes })}
        />
      </Block>
      <Block title="Lifted before?">
        <Segmented
          label="Experience"
          options={[
            { value: "new", label: "I'm new" },
            { value: "regular", label: "Yeah, a while" },
          ]}
          value={answers.experience}
          onChange={(experience) => set({ experience })}
        />
      </Block>
    </>
  );
}

/** The first reveal: the week their answers built, before they have saved a thing. */
export function WeekStep({ answers }: StepProps) {
  const workouts = buildPlan(planAnswersOf(answers));
  const name = answers.name.trim();
  const training = WEEK_ORDER.map((d, i) => (answers.days.includes(d) ? 0.15 + i * 0.07 : null)).filter((t) => t !== null);
  useBeats(training, "light", "success");
  return (
    <>
      <Heading title={name ? `That's your week, ${name}.` : "That's your week."} />

      <ul className="space-y-2">
        {WEEK_ORDER.map((d, i) => {
          const workout = workouts.find((w) => w.weekdays.includes(d));
          return (
            <li key={d}>
              <Rise
                index={i}
                className={cn(
                  "flex items-center gap-3.5 rounded-tile px-4",
                  workout ? "min-h-[64px] border border-line bg-fill" : "min-h-11",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-full text-callout font-bold",
                    workout ? "bg-accent text-on-accent" : "text-ink-3",
                  )}
                >
                  {WEEKDAY_LETTER[d]}
                </span>
                <span className="sr-only">{WEEKDAY_LONG[d]}:</span>
                {workout ? (
                  <>
                    <span className="min-w-0 flex-1 truncate text-headline font-semibold">{workout.name}</span>
                    <span className="num shrink-0 text-headline font-semibold text-ink-2">
                      {estimateMinutes(workout.exercises)} min
                    </span>
                  </>
                ) : (
                  <span className="flex-1 text-callout text-ink-3">Rest</span>
                )}
              </Rise>
            </li>
          );
        })}
      </ul>

      <p className="text-center text-callout text-ink-3">Change any of it, any time.</p>
    </>
  );
}
