"use client";

import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/cn";
import { addDays } from "@/lib/dates";
import {
  ALSO,
  COSTS,
  flipsOf,
  goalDateLabel,
  GYM_PRICE,
  GYMS,
  historyOf,
  LASTS,
  MAX_COSTS,
  moneyOf,
  NEXT_YEAR,
  RESTARTS,
  SAYS,
  YEARS,
  type History,
} from "@/lib/onboarding";
import { ChoiceTile, Choices, CountUp, EASE, Heading, Rise, useBeats } from "../parts";
import { Ruler } from "../Ruler";
import type { StepProps } from "./Intro";

const toggle = <T,>(list: T[], value: T, max = Infinity) =>
  list.includes(value) ? list.filter((v) => v !== value) : list.length < max ? [...list, value] : list;

/** Makes it about keeping their word, not only about the gym. Their picks suggest their habits later. */
export function AlsoStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="What else do you keep starting and dropping?" body="Pick any." />
      <div className="space-y-2" role="group" aria-label="What else you keep starting and dropping">
        {ALSO.map((o, i) => (
          <ChoiceTile
            key={o.label}
            index={i}
            multi
            compact
            title={o.label}
            selected={answers.also.includes(o.label)}
            onClick={() => set({ also: toggle(answers.also, o.label) })}
          />
        ))}
      </div>
    </>
  );
}

export function YearsStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="How long have you been trying to get this right?" />
      <Choices label="How long you have been trying" options={YEARS} value={answers.years} onPick={(years) => set({ years })} />
    </>
  );
}

export function RestartsStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="How many times have you started again?" />
      <Choices
        label="How many times you have started again"
        options={RESTARTS}
        value={answers.restarts}
        onPick={(restarts) => set({ restarts })}
      />
    </>
  );
}

export function LastsStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="How long do you usually last?" />
      <Choices label="How long you usually last" options={LASTS} value={answers.lasts} onPick={(lasts) => set({ lasts })} />
    </>
  );
}

const COLUMNS = 26;
const MOST_SQUARES = COLUMNS * 10;
/** Where in its stretch each attempt falls, so the bursts look like restarts and not a pattern. */
const DRIFT = [0.12, 0.58, 0.3, 0.7, 0.2, 0.46, 0.64, 0.08, 0.38, 0.74, 0.26, 0.52];

/** Every week since they first tried, lit where they trained: short bursts, then nothing. */
function WeeksWall({ history }: { history: History }) {
  const per = Math.ceil(history.weeks / MOST_SQUARES);
  const squares = Math.ceil(history.weeks / per);
  const length = Math.max(1, Math.round(history.lasts.weeks / per));
  const stretch = squares / history.restarts;
  const burstOf = new Map<number, number>();
  for (let b = 0; b < history.restarts; b++) {
    const from = Math.min(squares - length, Math.floor((b + DRIFT[b % DRIFT.length]) * stretch));
    for (let i = 0; i < length; i++) burstOf.set(from + i, b);
  }
  return (
    <div>
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${COLUMNS}, minmax(0, 1fr))` }}
        role="img"
        aria-label={`About ${history.trained} weeks of training in ${history.weeks}`}
      >
        {Array.from({ length: squares }, (_, i) => {
          const burst = burstOf.get(i);
          return burst === undefined ? (
            <span key={i} className="aspect-square rounded-[3px] bg-white/10" />
          ) : (
            <span
              key={i}
              className="pop-in aspect-square rounded-[3px] bg-accent"
              style={{ animationDelay: `${BURST_AT(burst) * 1000}ms` }}
            />
          );
        })}
      </div>
      <p className="pt-2 text-caption text-ink-3">{per === 1 ? "One square a week." : `One square is ${per} weeks.`}</p>
    </div>
  );
}

/** Seconds until each attempt lights up. The phone taps as it does. */
const BURST_AT = (burst: number) => 0.5 + burst * 0.14;

/** Months, until there are enough of them to be said in years. */
const span = (months: number) => (months < 24 ? { n: months, unit: months === 1 ? "month" : "months" } : { n: Math.round(months / 12), unit: "years" });

/** The pain number: what starting again has cost, from their own three answers. */
export function CostStep({ answers }: StepProps) {
  const history = historyOf(answers);
  useBeats(history ? Array.from({ length: history.restarts }, (_, b) => BURST_AT(b)) : [], "light", "heavy");

  if (!history) {
    return (
      <Heading
        title="You're early. Good."
        body="This is the cheapest it will ever be to fix. Most people only sort it after years of starting again."
      />
    );
  }

  const ahead = history.ahead;
  const trained = ahead ? span(ahead.trainedMonths) : null;
  return (
    <>
      <div className="space-y-3">
        <p className="text-callout font-semibold text-ink-2">{history.years.label} of trying. About</p>
        <h1 data-step-heading tabIndex={-1} className="flex items-end gap-3.5 !outline-none">
          <CountUp value={history.trained} duration={0.9} className="num text-[7.75rem] font-bold leading-[0.86]" />
          <span className="pb-1.5 text-title2 font-semibold leading-tight">
            weeks of
            <br />
            actual training
          </span>
        </h1>
      </div>

      <Rise index={1}>
        <WeeksWall history={history} />
      </Rise>

      <Rise index={2} className="space-y-1.5">
        <p className="text-balance text-title2 font-bold">The other {history.lost} or so went on starting again.</p>
        <p className="text-body text-ink-2">
          You&apos;ve done the same first {history.lasts.said} {history.times.said}.
        </p>
      </Rise>

      {ahead && trained ? (
        <Rise index={3}>
          <section className="material px-5 pb-5 pt-4">
            <h2 className="text-caption font-semibold text-ink-3">If nothing changes, {ahead.by}</h2>
            <dl className="grid grid-cols-2 gap-3 pt-2">
              <div className="flex flex-col-reverse">
                <dt className="pt-1 text-callout leading-snug text-ink-2">
                  {trained.unit} trained, out of {ahead.years} years
                </dt>
                <dd className="num text-[2.75rem] font-bold leading-none">{trained.n}</dd>
              </div>
              <div className="flex flex-col-reverse">
                <dt className="pt-1 text-callout leading-snug text-ink-2">more restarts</dt>
                <dd className="num text-[2.75rem] font-bold leading-none">{ahead.restarts}</dd>
              </div>
            </dl>
          </section>
        </Rise>
      ) : null}
    </>
  );
}

export function GymStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="Did you keep paying for a gym you weren't going to?" />
      <Choices label="Whether you kept paying for a gym" options={GYMS} value={answers.gym} onPick={(gym) => set({ gym })} />
    </>
  );
}

const pounds = (n: number) => `£${n.toLocaleString("en-GB")}`;

export function GymPriceStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="Roughly how much a month?" />
      <Rise index={1} className="py-2">
        <Ruler
          label="Gym price a month, in pounds"
          start={answers.gymPrice}
          min={GYM_PRICE.min}
          max={GYM_PRICE.max}
          step={GYM_PRICE.step}
          gap={16}
          major={4}
          mid={2}
          unit="a month"
          format={pounds}
          typed={false}
          onChange={(gymPrice) => set({ gymPrice })}
        />
      </Rise>
    </>
  );
}

/** Their own price multiplied out. It makes the one on the paywall look small. */
export function MoneyStep({ answers }: StepProps) {
  const money = moneyOf(answers);
  useBeats(money ? [0.2, 0.4, 0.6, 0.8, 1.05] : [], "selection", "heavy");
  if (!money) return <Heading title="Nothing wasted there." body="Good. One less thing to make up for." />;
  return (
    <div className="space-y-5 pt-8">
      <div className="space-y-2">
        <p className="text-callout font-semibold text-ink-2">About</p>
        <h1 data-step-heading tabIndex={-1} className="!outline-none">
          <CountUp value={money.pounds} format={pounds} duration={1} className="num block text-[7rem] font-bold leading-[0.9]" />
        </h1>
      </div>
      <Rise index={2} className="space-y-1.5">
        <p className="text-title2 font-bold">on a gym you weren&apos;t in.</p>
        <p className="text-body text-ink-2">
          {money.months} months at {pounds(answers.gymPrice)}.
        </p>
      </Rise>
    </div>
  );
}

export function SaysStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="What do you say when you stop?" />
      <Choices label="What you say when you stop" options={SAYS} value={answers.says} onPick={(says) => set({ says })} />
    </>
  );
}

export function CostsStep({ answers, set }: StepProps) {
  const full = answers.costs.length >= MAX_COSTS;
  return (
    <>
      <Heading title="What has it cost you?" body={`Pick up to ${MAX_COSTS === 3 ? "three" : MAX_COSTS}.`} />
      <div className="space-y-2" role="group" aria-label="What it has cost you">
        {COSTS.map((c, i) => {
          const on = answers.costs.includes(c.value);
          return (
            <ChoiceTile
              key={c.value}
              index={i}
              multi
              compact
              title={c.label}
              selected={on}
              disabled={!on && full}
              onClick={() => set({ costs: toggle(answers.costs, c.value, MAX_COSTS) })}
            />
          );
        })}
      </div>
    </>
  );
}

/** Seconds until each of their lines appears. */
const LINE_AT = (index: number) => 0.3 + index * 0.75;

/** Their own words, handed back one at a time. We write none of it but the last line. */
export function PlaybackStep({ answers }: StepProps) {
  const reduced = useReducedMotion();
  const lines = flipsOf(answers);
  const history = historyOf(answers);
  useBeats(
    Array.from({ length: lines.length + 1 }, (_, i) => LINE_AT(i)),
    "light",
    "heavy",
  );
  const line = (index: number) => ({
    initial: reduced ? false : ({ opacity: 0, y: 14 } as const),
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.5, delay: LINE_AT(index), ease: EASE },
  });
  return (
    <div className="space-y-6 pt-2">
      <h1 data-step-heading tabIndex={-1} className="sr-only">
        What you said
      </h1>
      {lines.map((l, i) => (
        <motion.p key={l.said} {...line(i)}>
          <span className="block pb-1 text-callout font-semibold text-ink-3">You said</span>
          <span className="block text-balance text-[2rem] font-bold leading-[1.12] tracking-tight text-ink-2">“{l.said}”</span>
        </motion.p>
      ))}
      <motion.p {...line(lines.length)} className={cn("text-balance text-[2rem] font-bold leading-[1.12] tracking-tight")}>
        {history ? `${history.years.said} of that.` : "That's enough of that."}
      </motion.p>
    </div>
  );
}

/** A year from today, on the calendar. A leap day falls back a day. */
const yearOn = (today: string) => (today.endsWith("-02-29") ? addDays(today, 365) : `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`);

/** The hardest push in the flow: the same day next year with nothing different. */
export function NextYearStep({ answers, set, today }: StepProps & { today: string }) {
  return (
    <>
      <Heading
        title={`${goalDateLabel(yearOn(today), today)}. Nothing's changed.`}
        body="Another start. A year older. Same promise. How does that sit?"
      />
      <Choices label="How that would sit" options={NEXT_YEAR} value={answers.nextYear} onPick={(nextYear) => set({ nextYear })} />
    </>
  );
}
