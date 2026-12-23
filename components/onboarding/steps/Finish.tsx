"use client";

import { HABITS, MAX_HABITS } from "@/lib/onboarding";
import { ChoiceGroup, Heading } from "../parts";
import type { StepProps } from "./Intro";

const toggle = (list: string[], value: string, max = Infinity) =>
  list.includes(value) ? list.filter((v) => v !== value) : list.length < max ? [...list, value] : list;

export function HabitsStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading
        title="What will you do every single day?"
        body="Small ones. Taking a supplement counts. Or skip it."
      />
      <ChoiceGroup
        title="Habits"
        hint={`${answers.habits.length} of ${MAX_HABITS}`}
        options={[...HABITS, ...answers.extraHabits]}
        selected={answers.habits}
        full={answers.habits.length >= MAX_HABITS}
        onToggle={(v) => set({ habits: toggle(answers.habits, v, MAX_HABITS) })}
        onAdd={(v) => set({ extraHabits: [...answers.extraHabits, v], habits: [...answers.habits, v] })}
        placeholder="Add your own habit"
      />
    </>
  );
}
