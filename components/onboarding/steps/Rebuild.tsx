"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { addDays, fromISO } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import {
  desireOf,
  goalDateLabel,
  historyOf,
  HORIZON_DAYS,
  noticesOf,
  outlookAt,
  PROGRAMME,
  recordDayOf,
  targetsOf,
  type Answers,
} from "@/lib/onboarding";
import hero from "../art/hero.jpg";
import phase1 from "../art/phase1.jpg";
import phase2 from "../art/phase2.jpg";
import phase3 from "../art/phase3.jpg";
import { CountUp, EASE, Heading, Rise, useBeats } from "../parts";
import type { StepProps } from "./Intro";

const cardDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** The last day of the 90, as a date. */
export const dayNinety = (today: string) => addDays(today, HORIZON_DAYS);

/** The 90 days as squares. The first `lit` are done. */
export function DaySquares({ lit = 0, columns = 18, className }: { lit?: number; columns?: number; className?: string }) {
  return (
    <div
      className={cn("grid gap-[3px]", className)}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      role="img"
      aria-label={`${HORIZON_DAYS} days, ${lit} done`}
    >
      {Array.from({ length: HORIZON_DAYS }, (_, i) => (
        <span key={i} className={cn("aspect-square rounded-[3px]", i < lit ? "bg-accent" : "bg-white/16")} />
      ))}
    </div>
  );
}

/** The programme as a thing with their name on it: 90 squares and the two dates. */
export function ProgrammeCard({ name, today, lit = 0, compact }: { name: string; today: string; lit?: number; compact?: boolean }) {
  const who = name.trim();
  return (
    <section className="relative overflow-hidden rounded-[24px]" aria-label={`${PROGRAMME}${who ? `, for ${who}` : ""}`}>
      <div aria-hidden="true" className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${hero.src})` }} />
      <div
        aria-hidden="true"
        className="absolute inset-0 shadow-[inset_0_0_0_1px_rgb(245_245_242/0.16)]"
        style={{ borderRadius: "inherit", background: "linear-gradient(180deg, rgb(7 9 13 / 0.3), rgb(7 9 13 / 0.9) 64%)" }}
      />
      <div className={cn("relative", compact ? "space-y-3 p-4" : "space-y-4 p-5")}>
        <p className="flex items-center justify-between gap-3">
          <span className="eyebrow">RepHold</span>
          <span className="eyebrow max-w-[60%] truncate !text-ink">{who || "Yours"}</span>
        </p>
        <p className={compact ? "pt-1" : "pt-10"}>
          <span className={cn("num block font-bold leading-[0.9]", compact ? "text-[3rem]" : "text-[4.75rem]")}>{HORIZON_DAYS} days</span>
          <span className="block pt-1.5 text-title2 font-bold text-accent">The Rebuild</span>
        </p>
        <DaySquares lit={lit} columns={compact ? 30 : 18} />
        <p className="num text-callout font-semibold text-ink-2">
          {cardDate.format(fromISO(today))} to {cardDate.format(fromISO(dayNinety(today)))}
        </p>
      </div>
    </section>
  );
}

/** Sets the terms before the questions that sting: honest answers, kept on the phone. */
export function TruthStep() {
  return (
    <div className="flex min-h-[60dvh] flex-col justify-end gap-5">
      <Heading
        eyebrow="Before we build anything"
        title={<span className="block text-[2.75rem] leading-[1.02]">First, the truth.</span>}
        body="A few questions about how it has actually gone. Answer like nobody's watching, because nobody is. These answers never leave this phone."
      />
      <Rise index={2}>
        <p className="pane text-headline font-semibold">Lie, and you get someone else&apos;s plan.</p>
      </Rise>
    </div>
  );
}

/** The 90 days as three stretches with one job each. The first names the day they usually stop. */
export function StretchesStep({ answers }: StepProps) {
  useBeats([0.25, 0.45, 0.65]);
  const record = recordDayOf(answers);
  const stretches = [
    {
      image: phase1,
      days: "Days 1 to 30",
      title: "Show up",
      body:
        record !== null && record <= 30
          ? `The only job is not disappearing. Day ${record} is where you usually stop. You go straight past it.`
          : "The only job is not disappearing. One tick a day, and the run stays alive.",
    },
    {
      image: phase2,
      days: "Days 31 to 60",
      title: "Build",
      body:
        record !== null && record > 30 && record <= 60
          ? `The weights go up. Day ${record} is where you usually stop. You go straight past it.`
          : "The weights go up. The mirror starts arguing with the old story.",
    },
    {
      image: phase3,
      days: `Days 61 to ${HORIZON_DAYS}`,
      title: "Hold",
      body:
        record !== null && record > 60
          ? `Day ${record} is where you usually stop. This time it's just another day you train.`
          : "It stops being something you're trying. It's just what you do now.",
    },
  ];
  return (
    <>
      <Heading eyebrow={PROGRAMME} title="Three stretches. One job each." />
      <ol className="space-y-3">
        {stretches.map((s, i) => (
          <li key={s.title}>
            <Rise index={i} className="relative overflow-hidden rounded-[24px]">
              <div aria-hidden="true" className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${s.image.src})` }} />
              <div
                aria-hidden="true"
                className="absolute inset-0 shadow-[inset_0_0_0_1px_rgb(245_245_242/0.14)]"
                style={{ borderRadius: "inherit", background: "linear-gradient(90deg, rgb(7 9 13 / 0.9) 25%, rgb(7 9 13 / 0.28))" }}
              />
              <div className="relative space-y-1 p-4">
                <p className="eyebrow !text-accent">{s.days}</p>
                <h2 className="text-title1 font-bold tracking-tight">{s.title}</h2>
                <p className="max-w-[30ch] text-callout text-ink-2">{s.body}</p>
              </div>
            </Rise>
          </li>
        ))}
      </ol>
    </>
  );
}

const W = 318;
const H = 176;
const FLOOR = H - 22;
const CEILING = 16;
const PAST = 150;

/**
 * Their goes so far against this one, drawn from their three answers: the same short climb
 * again and again, then one line that keeps going. Only shown to someone with a record to beat.
 */
export function RecordStep({ answers }: StepProps) {
  const reduced = useReducedMotion();
  const history = historyOf(answers);
  const day = recordDayOf(answers);
  useBeats(history && day !== null ? [0.3, 1.25] : [], "light", "success");
  if (!history || day === null) return null;

  const goes = Math.min(history.restarts, 8);
  const tooth = PAST / goes;
  const scale = (FLOOR - CEILING) / HORIZON_DAYS;
  const peak = FLOOR - history.recordDays * scale;
  const teeth = Array.from({ length: goes }, (_, i) => `L ${8 + (i + 1) * tooth - 2} ${peak} L ${8 + (i + 1) * tooth} ${FLOOR}`).join(" ");
  const from = 8 + PAST + 10;
  const to = W - 10;
  // Where this go crosses the height of every go before it.
  const crossX = from + ((to - from) * history.recordDays) / HORIZON_DAYS;
  const more = history.restarts > goes;

  return (
    <>
      <Heading
        title={`Day ${day} is the whole fight.`}
        body={`Your record is about a ${history.lasts.said}. Everything before day ${day} exists to get you past it.`}
      />
      <Rise index={1}>
        <section
          className="pane"
          role="img"
          aria-label={`Your last ${goes} goes each stopped at about day ${history.recordDays}. This one carries on to day ${HORIZON_DAYS}.`}
        >
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-hidden="true">
            <line x1="8" x2={W - 8} y1={FLOOR} y2={FLOOR} stroke="rgb(245 245 242 / 0.16)" strokeWidth="1" />
            <line x1="8" x2={W - 8} y1={peak} y2={peak} stroke="rgb(245 245 242 / 0.3)" strokeWidth="1" strokeDasharray="3 5" />
            <text x="8" y={peak - 7} fill="rgb(245 245 242 / 0.6)" fontSize="11" fontWeight="600">
              Your record
            </text>
            <motion.path
              d={`M 8 ${FLOOR} ${teeth}`}
              fill="none"
              stroke="rgb(245 245 242 / 0.5)"
              strokeWidth="2"
              strokeLinejoin="round"
              initial={reduced ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.9, delay: 0.2, ease: "linear" }}
            />
            <motion.path
              d={`M ${from} ${FLOOR} L ${to} ${CEILING}`}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="3.5"
              strokeLinecap="round"
              initial={reduced ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.8, delay: 1.1, ease: EASE }}
            />
            <circle cx={crossX} cy={peak} r="5.5" fill="var(--color-base)" stroke="var(--color-accent)" strokeWidth="2.5" />
            <text x={crossX + 10} y={peak + 15} fill="var(--color-ink)" fontSize="11" fontWeight="700">
              Day {day}
            </text>
            <circle cx={to} cy={CEILING} r="5.5" fill="var(--color-accent)" />
            <text x={to - 8} y={CEILING + 4} fill="var(--color-ink)" fontSize="11" fontWeight="700" textAnchor="end">
              Day {HORIZON_DAYS}
            </text>
            <text x="8" y={H - 5} fill="rgb(245 245 242 / 0.6)" fontSize="11">
              {more ? `${goes} of your goes so far` : `Your ${goes} goes so far`}
            </text>
            <text x={to} y={H - 5} fill="rgb(245 245 242 / 0.6)" fontSize="11" textAnchor="end">
              This one
            </text>
          </svg>
        </section>
      </Rise>
      <Rise index={2}>
        <dl className="divide-y divide-line">
          <div className="flex items-baseline justify-between gap-3 py-3">
            <dt className="text-callout text-ink-2">Every go so far</dt>
            <dd className="text-headline font-semibold text-ink-2">Gone by about day {history.recordDays}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-3">
            <dt className="text-callout text-ink-2">This one</dt>
            <dd className="text-headline font-bold text-accent">Day {day} is a marked stop</dd>
          </div>
        </dl>
      </Rise>
      <p className="text-caption text-ink-3">Drawn from your answers. Not a statistic about other people.</p>
    </>
  );
}

/** The day they asked for, said as if it has happened. The headline is their own answer. */
export function Day90Step({ answers, today }: StepProps & { today: string }) {
  useBeats([0.5, 0.7, 0.9], "light", "success");
  const end = outlookAt(answers, targetsOf(answers, today), today, HORIZON_DAYS);
  const desire = desireOf(answers);
  const notices = noticesOf(answers);
  const history = historyOf(answers);
  const stats = [
    { value: end.sessions, label: end.sessions === 1 ? "workout" : "workouts" },
    { value: HORIZON_DAYS, label: "days held" },
    { value: 0, label: "restarts", from: history?.restarts ?? 0 },
  ];
  return (
    <div className="space-y-5 pt-[35dvh]">
      <Heading
        eyebrow={`${goalDateLabel(end.date, today)} · Day ${HORIZON_DAYS}`}
        title={<span className="block text-[2.5rem] leading-[1.04]">{desire ? `${desire.done}.` : "You didn't quit this time."}</span>}
        body={notices?.line}
      />
      <Rise index={2}>
        <dl className="pane grid grid-cols-3 gap-2">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col-reverse">
              <dt className="pt-1 text-caption text-ink-2">{s.label}</dt>
              <dd className="num text-[2.5rem] font-bold leading-none">
                <CountUp value={s.value} from={s.from ?? 0} duration={1} />
              </dd>
            </div>
          ))}
        </dl>
      </Rise>
      <p className="text-headline font-semibold">Same person. Different evidence.</p>
      <p className="text-caption text-ink-3">The plan&apos;s count, if you stick to it.</p>
    </div>
  );
}

const BUILD_MS = 2600;

/**
 * A beat between the last question and their numbers, saying what was made from which answer.
 * It moves on by itself. With reduced motion it is all there at once and waits a moment.
 */
export function BuildingStep({ answers, today, onDone }: { answers: Answers; today: string; onDone: () => void }) {
  const reduced = useReducedMotion();
  const record = recordDayOf(answers);
  const end = outlookAt(answers, targetsOf(answers, today), today, HORIZON_DAYS);
  const days = answers.days.length;
  const habits = answers.habits.length;
  const lines = [
    record !== null ? `Day ${record} marked: your record to beat` : `${HORIZON_DAYS} days laid out, from today`,
    `${days} training ${days === 1 ? "day" : "days"} placed, ${end.sessions} workouts`,
    targetsOf(answers, today) ? "Protein and calories set" : null,
    habits > 0 ? `${habits} daily ${habits === 1 ? "habit" : "habits"} added` : null,
  ].filter((l) => l !== null);

  const [shown, setShown] = useState(reduced ? lines.length : 0);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const count = lines.length;
  useEffect(() => {
    if (reduced) {
      const t = setTimeout(() => done.current(), 1400);
      return () => clearTimeout(t);
    }
    const timers = Array.from({ length: count }, (_, i) =>
      setTimeout(
        () => {
          setShown(i + 1);
          haptic(i === count - 1 ? "success" : "light");
        },
        ((i + 1) * (BUILD_MS - 300)) / count,
      ),
    );
    timers.push(setTimeout(() => done.current(), BUILD_MS + 500));
    return () => timers.forEach(clearTimeout);
  }, [reduced, count]);

  const name = answers.name.trim();
  return (
    <div className="flex min-h-[62dvh] flex-col justify-center gap-6">
      <Heading eyebrow={name ? `${name}'s 90 days` : "Your 90 days"} title="Building your Rebuild" />
      <div className="h-2 overflow-hidden rounded-full bg-white/12" role="progressbar" aria-label="Building your plan" aria-valuetext={`${shown} of ${count} parts`}>
        <motion.div
          className="h-full origin-left rounded-full bg-accent"
          initial={reduced ? false : { scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: BUILD_MS / 1000, ease: "linear" }}
        />
      </div>
      <ul className="space-y-3.5" aria-live="polite">
        {lines.map((line, i) => {
          const on = i < shown;
          return (
            <li key={line} className={cn("flex items-center gap-3 transition-opacity duration-300", on ? "opacity-100" : "opacity-35")}>
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full transition-colors duration-300",
                  on ? "bg-accent text-on-accent" : "border border-line-strong",
                )}
              >
                {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
              </span>
              <span className="text-headline font-semibold">{line}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-callout text-ink-2">Made from your answers. Nobody else gets this one.</p>
    </div>
  );
}

/** The hand-off: day one of ninety has started, and one thing logged makes it count. */
export function DayOneStep({ answers }: { answers: Answers }) {
  useBeats([0.5], "success");
  const name = answers.name.trim();
  return (
    <div className="flex min-h-[64dvh] flex-col justify-end gap-5">
      <Heading
        eyebrow={`1 of ${HORIZON_DAYS}`}
        title={<span className="block text-[2.75rem] leading-[1.02]">{name ? `It's started, ${name}.` : "It's started."}</span>}
        body="Log one thing today and day 1 counts. That's the whole job."
      />
      <Rise index={2}>
        <DaySquares lit={1} className="pane" />
      </Rise>
    </div>
  );
}
