"use client";

import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { haptic } from "@/lib/haptics";
import {
  bodyOf,
  desireOf,
  goalDateLabel,
  HORIZON_DAYS,
  LASTS,
  NOTICES,
  outlookAt,
  targetsOf,
  weightLabel,
  type Answers,
} from "@/lib/onboarding";
import type { Unit } from "@/lib/units";
import { bodyWeightIn } from "@/lib/weight";
import { Choices, Heading, Rise, useBeats } from "../parts";
import type { StepProps } from "./Intro";

/** Gives the plan and the paywall their second line. */
export function NoticesStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="Who notices first?" />
      <Choices label="Who notices first" options={NOTICES} value={answers.notices} onPick={(notices) => set({ notices })} />
    </>
  );
}

/** A weight on the way, to the nearest half: any closer would claim to know. */
export const aboutWeight = (kg: number, unit: Unit) => `${Math.round(bodyWeightIn(kg, unit) * 2) / 2} ${unit}`;

/** The same day, both ways. The second card is the only bright thing on the screen. */
export function VersionsStep({ answers, today }: { answers: Answers; today: string }) {
  useBeats([0.35, 0.9], "light", "success");
  const end = outlookAt(answers, targetsOf(answers, today), today, HORIZON_DAYS);
  const body = bodyOf(answers);
  const desire = desireOf(answers);
  const lasts = LASTS.find((l) => l.value === answers.lasts);
  const lastGo = lasts ? Math.max(1, Math.round(lasts.weeks * answers.days.length)) : null;
  const past = lasts ? HORIZON_DAYS - Math.round(lasts.weeks * 7) : 0;
  const moves = end.weightKg !== null && body !== null;

  const same = [
    "One more restart",
    lastGo !== null ? `About ${lastGo} ${lastGo === 1 ? "workout" : "workouts"}` : null,
    moves ? `Still ${weightLabel(body.weightKg, answers.unit)}` : null,
    desire?.same ?? "Same as today",
  ].filter((line) => line !== null);

  const held: { n?: string; text: string }[] = [
    { n: String(end.sessions), text: end.sessions === 1 ? "workout" : "workouts" },
    ...(moves ? [{ n: aboutWeight(end.weightKg!, answers.unit), text: "on the scale" }] : []),
    ...(past > 0 ? [{ n: String(past), text: "days past your record" }] : []),
    { text: desire ? desire.done : "You didn't quit this time" },
  ];

  return (
    <>
      <Heading title={`${goalDateLabel(end.date, end.date)}. Two ways it goes.`} />
      <Rise index={1}>
        <section className="material px-5 py-4" aria-label="Same as before">
          <h2 className="pb-2 text-callout font-semibold text-ink-3">Same as before</h2>
          <ul className="space-y-1 text-body text-ink-3">
            {same.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      </Rise>
      <Rise index={3}>
        <section className="rounded-card border border-accent bg-accent-dim px-5 py-4" aria-label="You hold">
          <h2 className="pb-2 text-callout font-semibold">You hold</h2>
          <ul className="space-y-1.5 text-headline font-bold leading-snug">
            {held.map((line) => (
              <li key={line.text}>
                {line.n ? <span className="num pr-1.5 text-title2">{line.n}</span> : null}
                {line.text}
              </li>
            ))}
          </ul>
        </section>
      </Rise>
      <p className="text-center text-caption text-ink-3">An estimate, if you stick to it.</p>
    </>
  );
}

const HOLD_MS = 1500;
const RADIUS = 100;
const ROUND = 2 * Math.PI * RADIUS;

/**
 * The promise, made with a thumb: hold the ring until it closes. Letting go early empties it.
 * From a keyboard or a screen reader, and with reduced motion, one press is enough.
 */
export function CommitStep({ answers, onDone }: { answers: Answers; onDone: () => void }) {
  const reduced = useReducedMotion();
  const [state, setState] = useState<"idle" | "down" | "done">("idle");
  const timers = useRef<{ hold?: ReturnType<typeof setTimeout>; ticks?: ReturnType<typeof setInterval>; go?: ReturnType<typeof setTimeout> }>({});
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const t = timers.current;
    return () => {
      clearTimeout(t.hold);
      clearInterval(t.ticks);
      clearTimeout(t.go);
    };
  }, []);

  const stop = () => {
    clearTimeout(timers.current.hold);
    clearInterval(timers.current.ticks);
  };
  const finish = () => {
    stop();
    setState("done");
    haptic("success");
    timers.current.go = setTimeout(() => done.current(), 700);
  };
  const press = () => {
    if (state !== "idle") return;
    setState("down");
    haptic("medium");
    // The taps come faster as the ring closes.
    let beat = 0;
    timers.current.ticks = setInterval(() => haptic(++beat > 6 ? "light" : "selection"), 130);
    timers.current.hold = setTimeout(finish, HOLD_MS);
  };
  const release = () => {
    if (state !== "down") return;
    stop();
    setState("idle");
  };

  const name = answers.name.trim();
  return (
    <div className="flex min-h-[62dvh] flex-col items-center justify-center gap-7 text-center">
      <div className="space-y-2">
        <p className="text-callout font-semibold text-ink-2">{name ? `Last thing, ${name}` : "Last thing"}</p>
        <h1 data-step-heading tabIndex={-1} className="text-[2.75rem] font-bold leading-[1.02] tracking-[-0.03em] !outline-none">
          No more Mondays.
        </h1>
      </div>

      <button
        type="button"
        aria-label="Hold to promise yourself: no more Mondays"
        disabled={state === "done"}
        onPointerDown={reduced ? undefined : press}
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        // A press that is not a pointer's (a key, a screen reader) cannot be held, so it counts at once.
        onClick={(e) => {
          if (state === "idle" && (reduced || e.detail === 0)) finish();
        }}
        className="relative size-[216px] touch-none select-none rounded-full [-webkit-touch-callout:none]"
      >
        <svg viewBox="0 0 216 216" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="108" cy="108" r={RADIUS} fill="none" strokeWidth="10" stroke="rgb(255 255 255 / 0.1)" />
          <circle
            cx="108"
            cy="108"
            r={RADIUS}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            stroke="var(--color-accent)"
            strokeDasharray={ROUND}
            strokeDashoffset={state === "idle" ? ROUND : 0}
            style={{
              transition:
                state === "down" ? `stroke-dashoffset ${HOLD_MS}ms linear` : "stroke-dashoffset 420ms var(--ease-out-quint)",
            }}
          />
        </svg>
        <span
          className={cn(
            "absolute inset-[26px] grid place-items-center rounded-full text-title2 font-bold transition-[transform,background-color,color] duration-300",
            state === "done" ? "scale-100 bg-accent text-on-accent" : "bg-fill-strong",
            state === "down" && "scale-[0.94]",
          )}
        >
          {state === "done" ? "Done" : "Hold"}
        </span>
      </button>

      <p className="text-body text-ink-2" aria-live="polite">
        {state === "done" ? "That's a promise." : "Press and hold to promise yourself."}
      </p>
    </div>
  );
}
