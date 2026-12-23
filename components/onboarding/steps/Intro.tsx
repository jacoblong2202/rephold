"use client";

import { useReducedMotion } from "framer-motion";
import { Camera, Dumbbell, Flame, ListChecks } from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "@/components/ui/Logo";
import { TickBox } from "@/components/ui/TickBox";
import { cn } from "@/lib/cn";
import { WEEK_ORDER } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import { MAIN_GOALS, type Answers } from "@/lib/onboarding";
import { ChoiceTile, Heading, WeekPills, type PillState } from "../parts";

export type StepProps = {
  answers: Answers;
  set: (patch: Partial<Answers>) => void;
};

const DAY = [
  { icon: Dumbbell, title: "Push day", done: "6 exercises" },
  { icon: Camera, title: "Protein", done: "142 g" },
  { icon: ListChecks, title: "Habits", done: "3 of 3" },
];
const WEEK = 7;

/** The promise, shown as the thing itself: one day ticked off, then a whole week of them. */
export function WelcomeStep() {
  const reduced = useReducedMotion();
  const [count, setCount] = useState(0);
  const last = DAY.length + WEEK;
  const shown = reduced ? last : count;

  useEffect(() => {
    if (reduced) return;
    let n = 0;
    let timer: ReturnType<typeof setInterval> | undefined;
    const wait = setTimeout(() => {
      timer = setInterval(() => {
        n += 1;
        setCount(n);
        haptic(n === last ? "success" : "light");
        if (n >= last) clearInterval(timer);
      }, 300);
    }, 500);
    return () => {
      clearTimeout(wait);
      clearInterval(timer);
    };
  }, [reduced, last]);

  const days = Math.max(0, shown - DAY.length);
  const states: Record<number, PillState> = {};
  WEEK_ORDER.forEach((d, i) => {
    states[d] = i < days ? "done" : "planned";
  });

  return (
    <div className="space-y-7 pt-2">
      <Logo />
      <Heading
        title={
          <span className="block text-[2.75rem] leading-[1.02]">
            This time,
            <br />
            it sticks.
          </span>
        }
        body="Train. Eat. Tick it off. Do it again."
      />

      <section className="material p-1.5" aria-label="A day in RepHold">
        <ul>
          {DAY.map(({ icon: Icon, title, done }, i) => {
            const on = i < shown;
            return (
              <li key={title} className="flex min-h-[54px] items-center gap-3 px-3">
                <Icon className="size-5 shrink-0 text-ink-2" aria-hidden="true" />
                <span className="flex-1 text-body font-semibold">{title}</span>
                <span
                  className={cn("num text-callout text-ink-2 transition-opacity duration-300", on ? "opacity-100" : "opacity-0")}
                >
                  {done}
                </span>
                <TickBox checked={on} size={30} />
              </li>
            );
          })}
        </ul>
        <div className="mx-3 my-2 border-t border-line" />
        <WeekPills states={states} label="A full week, every day complete" />
        <p className="flex items-center justify-between gap-3 px-3 pb-2.5 pt-2">
          <span className="text-callout text-ink-2">Every day</span>
          <span className="flex items-center gap-1.5">
            <Flame
              className={cn("size-5 transition-colors duration-300", days > 0 ? "fill-streak/25 text-streak" : "text-ink-3")}
              aria-hidden="true"
            />
            <span className="num text-title2 font-bold leading-none">{days}</span>
            <span className="text-callout text-ink-2">day streak</span>
          </span>
        </p>
      </section>
    </div>
  );
}

export function NameStep({ answers, set, onEnter }: StepProps & { onEnter: () => void }) {
  return (
    <>
      <Heading title="Hey. What's your name?" />
      <div className="text-[2.5rem] font-bold leading-tight tracking-tight">
        <label htmlFor="onb-name" className="sr-only">
          First name
        </label>
        <input
          id="onb-name"
          className="w-full border-b-2 border-line-strong bg-transparent pb-2 caret-accent !outline-none transition-colors placeholder:text-white/20 focus:border-accent"
          value={answers.name}
          maxLength={60}
          autoComplete="given-name"
          autoCapitalize="words"
          placeholder="Alex"
          enterKeyHint="next"
          onChange={(e) => set({ name: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") onEnter();
          }}
        />
      </div>
    </>
  );
}

export function GoalStep({ answers, set }: StepProps) {
  const name = answers.name.trim();
  return (
    <>
      <Heading
        title={name ? `What do you really want, ${name}?` : "What do you really want?"}
      />
      <div className="space-y-2" role="radiogroup" aria-label="Main goal">
        {MAIN_GOALS.map((g, i) => (
          <ChoiceTile
            key={g.value}
            title={g.label}
            index={i}
            selected={answers.goal === g.value}
            onClick={() => set({ goal: g.value })}
          />
        ))}
      </div>
    </>
  );
}
