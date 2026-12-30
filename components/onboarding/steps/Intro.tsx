"use client";

import { Logo } from "@/components/ui/Logo";
import { goalDateLabel, MAIN_GOALS, PROGRAMME, type Answers } from "@/lib/onboarding";
import { ChoiceTile, Heading, Rise } from "../parts";
import { dayNinety, ProgrammeCard } from "./Rebuild";

export type StepProps = {
  answers: Answers;
  set: (patch: Partial<Answers>) => void;
};

/** The promise, with a date on it: day 90 arrives whatever they do, so the only question is who meets it. */
export function WelcomeStep({ today }: { today: string }) {
  const end = dayNinety(today);
  return (
    <div className="flex min-h-[66dvh] flex-col justify-between gap-8 pt-2">
      <Logo />
      <Heading
        eyebrow={PROGRAMME}
        title={
          <span className="block text-[3rem] leading-[1]">
            Day 90 is coming either way.
          </span>
        }
        body={`${goalDateLabel(end, today)}. Turn up to it rebuilt, or turn up exactly as you are now.`}
      />
    </div>
  );
}

/** Their name goes on the programme as they type it, so it is theirs before the first question. */
export function NameStep({ answers, set, today, onEnter }: StepProps & { today: string; onEnter: () => void }) {
  return (
    <>
      <Heading title="This one's yours." />
      <Rise index={1}>
        <ProgrammeCard name={answers.name} today={today} />
      </Rise>
      <div>
        <label htmlFor="onb-name" className="block pb-2 text-callout font-semibold text-ink-2">
          What do we call you?
        </label>
        <input
          id="onb-name"
          className="field"
          value={answers.name}
          maxLength={60}
          autoComplete="given-name"
          autoCapitalize="words"
          placeholder="First name"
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
      <Heading title={name ? `What are you actually here for, ${name}?` : "What are you actually here for?"} body="One answer. The real one." />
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
