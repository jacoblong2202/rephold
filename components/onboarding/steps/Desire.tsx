"use client";

import { motion } from "framer-motion";
import { ArrowRight, Camera, Flame } from "lucide-react";
import type { ReactNode } from "react";
import { Bar } from "@/components/diet/MacroGoals";
import { cn } from "@/lib/cn";
import { addDays } from "@/lib/dates";
import { DESIRES, goalDateLabel, HORIZON_DAYS, STRUGGLES, type Struggle } from "@/lib/onboarding";
import { ChoiceTile, EASE, Heading, Rise, useBeats, WeekPills } from "../parts";
import type { StepProps } from "./Intro";

/** Asks straight out what went wrong before, in words they would use themselves. */
export function StruggleStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="So why does it fall apart?" />
      <div className="space-y-2.5" role="radiogroup" aria-label="Why it falls apart">
        {STRUGGLES.map((s, i) => (
          <ChoiceTile
            key={s.value}
            index={i}
            title={s.label}
            selected={answers.struggle === s.value}
            onClick={() => set({ struggle: s.value })}
          />
        ))}
      </div>
    </>
  );
}

/**
 * The answer to that, straight away: take the blame off it, then show the one part
 * of RepHold that deals with it. Every example is marked as one.
 */
const TURNS: Record<Struggle, { title: string; body: string; demo: ReactNode }> = {
  fade: {
    title: "You're not lazy. Every plan you tried was built to be quit.",
    body: "Three days you'll do beats five you won't.",
    demo: <RepeatDemo />,
  },
  slip: {
    title: "One bad day doesn't ruin anything.",
    body: "Miss one here and your streak survives.",
    demo: <FreezeDemo />,
  },
  progress: {
    title: "You've been guessing. That stops now.",
    body: "See what you lifted last time. Beat it.",
    demo: <SetDemo />,
  },
  food: {
    title: "You don't have to live on chicken and rice.",
    body: "Take a photo. Get the numbers. Carry on.",
    demo: <FoodDemo />,
  },
  busy: {
    title: "Some days you've got nothing left. Fine.",
    body: "Move the workout. Keep the streak.",
    demo: <MoveDemo />,
  },
};

export function TurnStep({ answers }: StepProps) {
  const turn = TURNS[answers.struggle ?? "fade"];
  return (
    <>
      <Heading title={turn.title} body={turn.body} />
      <Rise index={3}>{turn.demo}</Rise>
    </>
  );
}

/** Puts a date on the future and lets them fill it in. */
export function DesireStep({ answers, set, today }: StepProps & { today: string }) {
  // No year, even across New Year: 90 days should feel close.
  const on = addDays(today, HORIZON_DAYS);
  return (
    <>
      <Heading title={`Where do you want to be on ${goalDateLabel(on, on)}?`} body={`That's ${HORIZON_DAYS} days from today.`} />
      <div className="space-y-2.5" role="radiogroup" aria-label={`Where you want to be in ${HORIZON_DAYS} days`}>
        {DESIRES.map((d, i) => (
          <ChoiceTile
            key={d.value}
            index={i}
            title={d.label}
            selected={answers.desire === d.value}
            onClick={() => set({ desire: d.value })}
          />
        ))}
      </div>
    </>
  );
}

// ── the examples ────────────────────────────────────────────────────────

function Demo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="material space-y-4 p-4" aria-label={label}>
      <p className="text-caption font-semibold text-ink-3">Example</p>
      {children}
    </section>
  );
}

const total = (weeks: number[]) => weeks.reduce((sum, n) => sum + n, 0);
const STRONG_START = [5, 5, 4, 1, 0, 0, 0, 0];
const REPEATABLE = [3, 3, 3, 3, 3, 3, 3, 3];

function RepeatDemo() {
  useBeats([0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2]);
  return (
    <Demo label="Two ways to spend eight weeks">
      <WeeksRow title="Five a week, then nothing" weeks={STRONG_START} />
      <div className="border-t border-line" />
      <WeeksRow title="Three a week, every week" weeks={REPEATABLE} strong />
    </Demo>
  );
}

/** One column a week, one dot a session. */
function WeeksRow({ title, weeks, strong }: { title: string; weeks: number[]; strong?: boolean }) {
  return (
    <div>
      <p className="text-callout font-semibold">{title}</p>
      <div className="flex items-end justify-between gap-4 pt-2">
        <div className="flex flex-1 items-end gap-2" aria-hidden="true">
          {weeks.map((n, week) => (
            <span key={week} className="flex h-[58px] flex-1 flex-col-reverse items-center gap-1">
              {Array.from({ length: Math.max(n, 1) }, (_, i) => (
                <motion.span
                  key={i}
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2, delay: 0.25 + week * 0.08, ease: EASE }}
                  className={cn("size-2 rounded-full", n === 0 ? "bg-white/12" : strong ? "bg-accent" : "bg-ink-3")}
                />
              ))}
            </span>
          ))}
        </div>
        <p className="w-[72px] shrink-0 text-right">
          <span className={cn("num block text-title1 font-bold leading-none", strong && "text-accent")}>{total(weeks)}</span>
          <span className="block pt-1 text-caption text-ink-2">sessions</span>
        </p>
      </div>
    </div>
  );
}

function FreezeDemo() {
  useBeats([0.4], "success");
  return (
    <Demo label="A week with one missed day">
      <div className="-mx-1.5">
        <WeekPills
          states={{ 1: "done", 2: "done", 3: "done", 4: "frozen", 5: "done", 6: "done", 0: "done" }}
          label="Six days complete and one covered by a streak freeze"
        />
      </div>
      <p className="flex items-center justify-between gap-3">
        <span className="text-callout text-ink-2">Missed Thursday. Still going.</span>
        <Streak days={18} />
      </p>
    </Demo>
  );
}

function Streak({ days }: { days: number }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <Flame className="size-5 fill-streak/25 text-streak" aria-hidden="true" />
      <span className="num text-title2 font-bold leading-none">{days}</span>
      <span className="text-callout text-ink-2">days</span>
    </span>
  );
}

function SetDemo() {
  useBeats([0.4], "success");
  return (
    <Demo label="A set with last time's numbers">
      <div>
        <p className="text-headline font-semibold">Bench press</p>
        <p className="text-callout text-ink-2">Last time 60 × 8. Try 62.5.</p>
      </div>
      <div className="flex items-end justify-between gap-3">
        <p>
          <span className="num block text-title1 font-bold leading-none text-ink-2">60 kg</span>
          <span className="block pt-1 text-caption text-ink-2">Last Tuesday</span>
        </p>
        <ArrowRight className="mb-5 size-5 text-ink-3" aria-hidden="true" />
        <p className="text-right">
          <span className="num block text-display font-bold leading-none text-accent">62.5 kg</span>
          <span className="block pt-1 text-caption text-ink-2">Today</span>
        </p>
      </div>
    </Demo>
  );
}

function FoodDemo() {
  useBeats([0.4], "success");
  return (
    <Demo label="A meal logged from a photo">
      <div className="flex items-center gap-3.5">
        <span className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-accent-dim text-accent">
          <Camera className="size-5" aria-hidden="true" />
        </span>
        <p className="min-w-0 flex-1">
          <span className="block text-headline font-semibold">Pizza, three slices</span>
          <span className="block text-callout text-ink-2">From one photo</span>
        </p>
        <p className="shrink-0 text-right">
          <span className="num block text-title2 font-bold leading-none">780</span>
          <span className="block pt-1 text-caption text-ink-2">kcal</span>
        </p>
      </div>
      <div className="space-y-2">
        <p className="flex items-baseline justify-between gap-3 text-callout text-ink-2">
          <span>Protein today</span>
          <span>
            <span className="num text-headline font-bold text-ink">118</span> of 140 g
          </span>
        </p>
        <Bar label="Protein today, in this example" total={118} goal={140} />
      </div>
    </Demo>
  );
}

function MoveDemo() {
  useBeats([0.4], "success");
  return (
    <Demo label="A workout moved to another day">
      <div>
        <p className="text-headline font-semibold">Push</p>
        <p className="flex items-center gap-2 pt-1 text-body">
          <span className="text-ink-3 line-through">Tuesday</span>
          <ArrowRight className="size-4 text-ink-3" aria-hidden="true" />
          <span className="sr-only">moved to</span>
          <span className="font-semibold text-accent">Thursday</span>
        </p>
      </div>
      <p className="flex items-center justify-between gap-3 border-t border-line pt-4">
        <span className="text-callout text-ink-2">Streak still going</span>
        <Streak days={12} />
      </p>
    </Demo>
  );
}
