"use client";

import { motion, useReducedMotion } from "framer-motion";
import { addDays } from "@/lib/dates";
import {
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
  yearAheadOf,
  YEARS,
  type History,
} from "@/lib/onboarding";
import { ChoiceTile, Choices, CountUp, EASE, Heading, Rise, useBeats } from "../parts";
import { Ruler } from "../Ruler";
import type { StepProps } from "./Intro";

const toggle = <T,>(list: T[], value: T, max = Infinity) =>
  list.includes(value) ? list.filter((v) => v !== value) : list.length < max ? [...list, value] : list;

export function YearsStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="How long have you been trying to sort this out?" body="From the first time you said “right, this time”." />
      <Choices label="How long you have been trying" options={YEARS} value={answers.years} onPick={(years) => set({ years })} />
    </>
  );
}

export function RestartsStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="How many times have you started again?" body="New plan, new trainers, new Monday. Count all of them." />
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
      <Heading title="How long before it falls apart?" body="On an honest average." />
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
      <p className="pt-2 text-caption text-ink-3">
        {per === 1 ? "One square a week since you started." : `One square is ${per} weeks.`} Lit means you trained.
      </p>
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
        <p className="eyebrow !text-accent">Your numbers, not ours</p>
        <h1 data-step-heading tabIndex={-1} className="flex items-end gap-3.5 !outline-none">
          <span className="sr-only">About </span>
          <CountUp value={history.lost} duration={0.9} className="num text-[7.75rem] font-bold leading-[0.86]" />
          <span className="pb-1.5 text-title2 font-semibold leading-tight">
            weeks spent
            <br />
            starting again.
          </span>
        </h1>
      </div>

      <Rise index={1} className="space-y-1.5">
        <p className="text-body text-ink-2">
          {history.years.said} of trying. About {history.trained} {history.trained === 1 ? "week" : "weeks"} of actual training. The rest
          went on Mondays.
        </p>
        <p className="text-body text-ink-2">
          You&apos;ve done the same first {history.lasts.said} {history.times.said}.
        </p>
      </Rise>

      <Rise index={2}>
        <WeeksWall history={history} />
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
      <Heading title="Did you keep paying for a gym you weren't going to?" body="Direct debits count." />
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
    <div className="flex min-h-[60dvh] flex-col justify-end gap-5">
      <div className="space-y-2">
        <p className="eyebrow !text-accent">And it wasn&apos;t free</p>
        <h1 data-step-heading tabIndex={-1} className="!outline-none">
          <span className="block text-title2 font-semibold text-ink-2">About</span>
          <CountUp value={money.pounds} format={pounds} duration={1} className="num block text-[6.5rem] font-bold leading-[0.9]" />
          <span className="block pt-2 text-balance text-title1 font-bold tracking-tight">paid to a gym you weren&apos;t in.</span>
        </h1>
      </div>
      <Rise index={2} className="space-y-3">
        <p className="text-body text-ink-2">
          {money.months} {money.months === 1 ? "month" : "months"} of direct debits for a building you walked past.
        </p>
        <p className="pane num text-callout font-semibold text-ink-2">
          {pounds(answers.gymPrice)} a month · {money.months} months unused
        </p>
      </Rise>
    </div>
  );
}

export function SaysStep({ answers, set }: StepProps) {
  return (
    <>
      <Heading title="What do you say when you stop?" body="Pick the one you've heard in your own voice." />
      <Choices label="What you say when you stop" options={SAYS} value={answers.says} onPick={(says) => set({ says })} />
    </>
  );
}

export function CostsStep({ answers, set }: StepProps) {
  const full = answers.costs.length >= MAX_COSTS;
  return (
    <>
      <Heading title="What has quitting actually cost you?" body={`Up to ${MAX_COSTS === 3 ? "three" : MAX_COSTS}. The ones that sting.`} />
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

/** Seconds until each part appears. */
const LINE_AT = (index: number) => 0.3 + index * 0.6;

/** The diagnosis, made of nothing but what they just said: their numbers, then their own lines struck through. */
export function PlaybackStep({ answers }: StepProps) {
  const reduced = useReducedMotion();
  const lines = flipsOf(answers);
  const history = historyOf(answers);
  useBeats([LINE_AT(0), LINE_AT(1), LINE_AT(2)], "light", "heavy");
  const part = (index: number) => ({
    initial: reduced ? false : ({ opacity: 0, y: 14 } as const),
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.5, delay: LINE_AT(index), ease: EASE },
  });
  return (
    <div className="space-y-5 pt-1">
      <div className="space-y-3">
        <p className="inline-block rounded-full border border-line-strong px-3 py-1 text-caption font-semibold text-ink-2">
          What you just told us
        </p>
        <h1 data-step-heading tabIndex={-1} className="text-balance text-[2.25rem] font-bold leading-[1.06] tracking-tight !outline-none">
          {history ? (
            <>
              You don&apos;t have a fitness problem. <span className="text-accent">You have a finishing problem.</span>
            </>
          ) : (
            <>
              You know what to do. <span className="text-accent">Nothing has been holding you to it.</span>
            </>
          )}
        </h1>
      </div>

      {history ? (
        <motion.section {...part(0)} className="pane space-y-2">
          <h2 className="eyebrow">Based on your answers</h2>
          <p className="text-headline font-semibold">
            {history.years.said}. {history.times.value === "lost" ? "More restarts than you can count" : `About ${history.restarts} restarts`}. A{" "}
            {history.lasts.said} each time.
          </p>
          <p className="text-callout text-ink-2">
            You&apos;ve known what to do the whole way through. Knowing was never the part that was missing.
          </p>
        </motion.section>
      ) : null}

      <motion.ul {...part(1)} className="space-y-2">
        {lines.map((l) => (
          <li key={l.said} className="text-headline font-semibold text-ink-3 line-through decoration-ink-3 decoration-2">
            <span className="sr-only">You said: </span>“{l.said}”
          </li>
        ))}
      </motion.ul>

      <motion.p {...part(2)} className="text-balance text-title2 font-bold">
        That isn&apos;t who you are. It&apos;s a pattern. And a pattern doesn&apos;t break on its own.
      </motion.p>
    </div>
  );
}

/** A year from today, on the calendar. A leap day falls back a day. */
const yearOn = (today: string) => (today.endsWith("-02-29") ? addDays(today, 365) : `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`);

/** The hardest push in the flow: the same day next year with nothing different, in their own numbers. */
export function NextYearStep({ answers, set, today }: StepProps & { today: string }) {
  const history = historyOf(answers);
  const ahead = yearAheadOf(answers);
  const says = SAYS.find((s) => s.value === answers.says);
  const counted = history && history.times.value !== "lost";
  const lines = [
    ahead && history ? (counted ? `About restart number ${history.restarts + ahead.restarts}.` : "Another restart you won't bother counting.") : null,
    ahead?.pounds ? `About another ${pounds(ahead.pounds)} to the gym.` : null,
    says ? `Still saying “${says.said}”` : null,
  ].filter((l) => l !== null);
  return (
    <div className="space-y-5 pt-[14dvh]">
      <Heading
        eyebrow={goalDateLabel(yearOn(today), today)}
        title="Same bed. Same bag by the door. A year older."
      />
      {lines.length > 0 ? (
        <Rise index={1}>
          <ul className="space-y-1 text-headline font-semibold text-ink-2">
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </Rise>
      ) : null}
      <div className="space-y-2.5">
        <h2 className="text-headline font-bold">How does that sit?</h2>
        <Choices label="How that would sit" options={NEXT_YEAR} value={answers.nextYear} onPick={(nextYear) => set({ nextYear })} />
      </div>
    </div>
  );
}
