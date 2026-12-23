"use client";

import { Chip, Segmented } from "@/components/ui/controls";
import { cn } from "@/lib/cn";
import { WEEKDAY_LETTER, WEEKDAY_LONG, WEEK_ORDER } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import {
  GOALS,
  KIT,
  KIT_PRESETS,
  MAX_DAYS,
  sameKit,
  SPLIT_NAME,
  type Kit,
  type Minutes,
  type PlanAnswers,
} from "@/lib/planBuilder";

const LENGTHS: { value: `${Minutes}`; label: string }[] = [
  { value: "30", label: "30 min" },
  { value: "45", label: "45 min" },
  { value: "60", label: "60 min" },
  { value: "75", label: "75 min" },
];

/** The five questions behind a plan. Controlled, so onboarding and the builder share it. */
export function PlanQuestions({
  answers,
  onChange,
}: {
  answers: PlanAnswers;
  onChange: (next: PlanAnswers) => void;
}) {
  const set = (patch: Partial<PlanAnswers>) => onChange({ ...answers, ...patch });
  const toggleKit = (k: Kit) =>
    set({ kit: answers.kit.includes(k) ? answers.kit.filter((x) => x !== k) : [...answers.kit, k] });
  const full = answers.days.length >= MAX_DAYS;

  return (
    <div className="space-y-6">
      <Question title="What are you training for?">
        <div className="space-y-2" role="radiogroup" aria-label="Goal">
          {GOALS.map((g) => {
            const on = answers.goal === g.value;
            return (
              <button
                key={g.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  if (!on) haptic("selection");
                  set({ goal: g.value });
                }}
                className={cn(
                  "pressable flex min-h-[62px] w-full flex-col justify-center rounded-tile border px-4 py-2.5 text-left",
                  on ? "border-accent bg-accent-dim" : "border-line bg-fill",
                )}
              >
                <span className="text-body font-semibold">{g.label}</span>
                <span className="text-caption text-ink-2">{g.hint}</span>
              </button>
            );
          })}
        </div>
      </Question>

      <Question title="What can you train with?" hint="Bodyweight exercises are always included.">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Quick picks">
          {KIT_PRESETS.map((p) => (
            <Chip key={p.label} selected={sameKit(answers.kit, p.kit)} onClick={() => set({ kit: p.kit })}>
              {p.label}
            </Chip>
          ))}
        </div>
        <p className="px-1 pb-2 pt-4 text-caption font-semibold text-ink-3">Or tick what you have</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Equipment">
          {KIT.map((k) => (
            <Chip key={k.value} selected={answers.kit.includes(k.value)} onClick={() => toggleKit(k.value)}>
              {k.label}
            </Chip>
          ))}
        </div>
      </Question>

      <Question
        title="Which days will you train?"
        hint={
          answers.days.length === 0
            ? "Pick between one and six days."
            : `${SPLIT_NAME[answers.days.length]}.${full ? " One day stays free to rest." : ""}`
        }
      >
        <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Training days">
          {WEEK_ORDER.map((d) => {
            const on = answers.days.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={WEEKDAY_LONG[d]}
                disabled={!on && full}
                onClick={() => {
                  haptic("selection");
                  set({ days: on ? answers.days.filter((x) => x !== d) : [...answers.days, d] });
                }}
                className={cn(
                  "pressable grid aspect-square min-h-11 place-items-center rounded-full border text-callout font-semibold disabled:opacity-40",
                  on ? "border-accent bg-accent-dim text-ink" : "border-line bg-fill text-ink-2",
                )}
              >
                {WEEKDAY_LETTER[d]}
              </button>
            );
          })}
        </div>
      </Question>

      <Question title="How long have you been lifting?">
        <Segmented
          label="Experience"
          options={[
            { value: "new", label: "New to it" },
            { value: "regular", label: "A while" },
          ]}
          value={answers.experience}
          onChange={(experience) => set({ experience })}
        />
        <p className="px-1 pt-2 text-caption text-ink-3">
          {answers.experience === "new"
            ? "Fewer sets and simpler movements to learn on."
            : "More sets, and barbell lifts where you have the kit."}
        </p>
      </Question>

      <Question title="How long is a session?">
        <Segmented
          label="Session length"
          options={LENGTHS}
          value={String(answers.minutes) as `${Minutes}`}
          onChange={(v) => set({ minutes: Number(v) as Minutes })}
        />
      </Question>
    </div>
  );
}

function Question({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="px-1 text-headline font-semibold">{title}</h2>
      {hint ? <p className="px-1 pt-0.5 text-caption text-ink-2">{hint}</p> : null}
      <div className="pt-3">{children}</div>
    </section>
  );
}
