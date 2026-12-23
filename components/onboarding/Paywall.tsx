"use client";

import { CalendarCheck, Camera, Dumbbell, Flame, LoaderCircle, Shuffle, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { addDays, weekdayOf } from "@/lib/dates";
import {
  desireOf,
  goalDateLabel,
  historyOf,
  milestonesOf,
  moneyOf,
  noticesOf,
  STRUGGLES,
  targetsOf,
  type Answers,
  type Billing,
  type Struggle,
} from "@/lib/onboarding";
import { PAYMENTS_LIVE, PLANS, restore, SAVING, YEARLY_PRICE } from "@/lib/purchases";
import { TESTIMONIALS } from "@/lib/testimonials";
import { bodyWeightIn } from "@/lib/weight";
import { CountUp, Rise } from "./parts";
import { Testimonials } from "./Testimonials";

/** What changes for them, then the part of the app that does it. The one that answers their struggle goes first. */
const OUTCOMES: { solves: Struggle; icon: LucideIcon; title: string; body: string }[] = [
  {
    solves: "fade",
    icon: CalendarCheck,
    title: "You finish what you start",
    body: "A plan built for your days and your kit",
  },
  { solves: "food", icon: Camera, title: "You know what you're eating", body: "Calories and protein from one photo" },
  {
    solves: "slip",
    icon: Flame,
    title: "One bad day stays one bad day",
    body: "Two streak freezes, every week",
  },
  { solves: "progress", icon: Dumbbell, title: "You can see it working", body: "Your last numbers beside every set" },
  { solves: "busy", icon: Shuffle, title: "Tired days still count", body: "Move the session and keep your streak" },
];

const firstFor = <T extends { solves: Struggle }>(items: T[], struggle: Struggle | null) => [
  ...items.filter((i) => i.solves === struggle),
  ...items.filter((i) => i.solves !== struggle),
];

/** The day they pictured, sold as if it has already happened. The prices sit in `PlanDock`. */
export function Paywall({
  answers,
  today,
  onRestored,
}: {
  answers: Answers;
  today: string;
  /** A membership already paid for was found, so there is nothing to buy. */
  onRestored: () => void;
}) {
  const name = answers.name.trim();
  const desire = desireOf(answers);
  const notices = noticesOf(answers);
  const history = historyOf(answers);
  const money = moneyOf(answers);
  const struggle = STRUGGLES.find((s) => s.value === answers.struggle);
  const milestones = milestonesOf(answers, targetsOf(answers, today), today);
  const day = milestones.find((m) => m.desire) ?? milestones[milestones.length - 1];
  const weight = day.weightKg === null ? null : Math.round(bodyWeightIn(day.weightKg, answers.unit) * 2) / 2;
  const quotes = firstFor(
    TESTIMONIALS.filter((t) => t.real || !PAYMENTS_LIVE),
    answers.struggle,
  );

  return (
    <>
      <div className="space-y-2.5">
        <p className="text-headline font-semibold text-accent">
          {goalDateLabel(day.date, today)}
          {name ? `, ${name}` : ""}
        </p>
        {/* The headline is their own answer, not a claim of ours. */}
        <h1
          data-step-heading
          tabIndex={-1}
          className="text-balance text-[2.75rem] font-bold leading-[1.02] tracking-[-0.03em] !outline-none"
        >
          {desire ? `${desire.done}.` : "You didn't quit this time."}
        </h1>
        {notices ? <p className="text-body text-ink-2">{notices.line}</p> : null}
      </div>

      {/* What starting again has cost them, in their own numbers, against what stopping it costs. */}
      {history ? (
        <Rise index={1}>
          <section className="material px-5" aria-label="The cost so far, and the price">
            <dl className="divide-y divide-line">
              <div className="flex items-baseline justify-between gap-3 py-3.5">
                <dt className="text-callout text-ink-2">Starting again</dt>
                <dd className="num whitespace-nowrap text-title2 font-bold text-ink-3 line-through decoration-2">
                  {history.lost} weeks{money ? ` · £${money.pounds.toLocaleString("en-GB")}` : ""}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-3.5">
                <dt className="text-callout text-ink-2">Not starting again</dt>
                <dd className="num whitespace-nowrap text-title2 font-bold">
                  {PLANS.yearly.price} {PLANS.yearly.per}
                </dd>
              </div>
            </dl>
          </section>
        </Rise>
      ) : null}

      <Rise index={2}>
        <section className="material space-y-4 p-5" aria-label={`Your next ${day.day} days`}>
          <DayWall days={day.day} trainingDays={answers.days} today={today} />
          <dl className="flex justify-between gap-3">
            <Figure value={day.day} label="days done" />
            <Figure value={day.sessions} label="workouts" />
            {weight !== null ? (
              <Figure value={weight} label={day.goal ? `${answers.unit}, your goal` : `${answers.unit}, about`} />
            ) : null}
          </dl>
          <p className="text-caption text-ink-3">An estimate, if you stick to it.</p>
        </section>
      </Rise>

      {quotes.length > 0 ? (
        <section className="space-y-3.5">
          <h2 className="text-title2 font-bold">They nearly quit too.</h2>
          <Testimonials items={quotes} />
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-title2 font-bold">What&apos;s different this time</h2>
        <ul className="divide-y divide-line">
          {firstFor(OUTCOMES, answers.struggle).map(({ solves, icon: Icon, title, body }) => (
            <li key={solves} className="flex items-center gap-4 py-4">
              <Icon className="size-6 shrink-0 text-accent" aria-hidden="true" />
              <span className="min-w-0">
                {struggle?.value === solves ? (
                  <span className="block text-callout text-ink-3 line-through">{struggle.label}</span>
                ) : null}
                <span className="block text-headline font-semibold">{title}</span>
                <span className="block text-callout text-ink-2">{body}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-balance pb-2 text-title2 font-bold">
        {goalDateLabel(day.date, today)} is coming either way.{" "}
        <span className="text-accent">Get there having done it.</span>
      </p>

      <SmallPrint onRestored={onRestored} />
    </>
  );
}

/** What Apple asks every paywall to say and offer: how it renews, a way back in, and the terms. */
function SmallPrint({ onRestored }: { onRestored: () => void }) {
  const [state, setState] = useState<"idle" | "looking" | "none" | "failed">("idle");

  async function onRestore() {
    setState("looking");
    try {
      if (await restore()) return onRestored();
      setState("none");
    } catch {
      setState("failed");
    }
  }

  return (
    <footer className="space-y-1 pb-2 text-center text-caption text-ink-3">
      <p className="text-balance">
        {PLANS.monthly.price} a month, or {YEARLY_PRICE} a year. Renews
        automatically until you cancel, which you can do any time in your Apple Account settings.
      </p>
      <p className="flex flex-wrap items-center justify-center gap-x-4">
        <button
          type="button"
          onClick={onRestore}
          disabled={state === "looking"}
          className="pressable min-h-11 font-semibold text-ink-2 underline underline-offset-2"
        >
          Restore purchases
        </button>
        <Link href="/terms" className="inline-flex min-h-11 items-center font-semibold text-ink-2 underline underline-offset-2">
          Terms
        </Link>
        <Link href="/privacy" className="inline-flex min-h-11 items-center font-semibold text-ink-2 underline underline-offset-2">
          Privacy
        </Link>
      </p>
      <p role="status" className="min-h-4">
        {state === "none"
          ? "No membership found for this Apple Account."
          : state === "failed"
            ? "Couldn't check just now. Try again."
            : null}
      </p>
    </footer>
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  const half = !Number.isInteger(value);
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-callout text-ink-2">{label}</dt>
      <dd className="num text-[2.75rem] font-bold leading-none">
        <CountUp value={half ? value * 2 : value} format={(n) => String(half ? n / 2 : n)} duration={1.4} />
      </dd>
    </div>
  );
}

/** Every day between now and then, filling in. The bright ones are the days they said they can train. */
function DayWall({ days, trainingDays, today }: { days: number; trainingDays: number[]; today: string }) {
  return (
    <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-[5px]" aria-hidden="true">
      {Array.from({ length: days }, (_, i) => {
        const trains = trainingDays.includes(weekdayOf(addDays(today, i)));
        return (
          <span
            key={i}
            className={cn("pop-in aspect-square rounded-[5px]", trains ? "bg-accent" : "bg-accent/25")}
            style={{ animationDelay: `${250 + i * 14}ms` }}
          />
        );
      })}
    </div>
  );
}

/** Both prices, always in reach. Tapping one is the choice: there is no second button to find. */
export function PlanDock({ choosing, onChoose }: { choosing: Billing | null; onChoose: (billing: Billing) => void }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-40 mx-auto w-full max-w-[430px] px-3"
      style={{ bottom: "var(--float-bottom)" }}
    >
      <div
        role="group"
        aria-label="Membership"
        className="glass bar-in pointer-events-auto space-y-2 rounded-[32px] p-2.5"
      >
        {(["yearly", "monthly"] as const).map((billing) => {
          const plan = PLANS[billing];
          const yearly = billing === "yearly";
          return (
            <button
              key={billing}
              type="button"
              onClick={() => onChoose(billing)}
              disabled={choosing !== null}
              aria-busy={choosing === billing || undefined}
              className={cn(
                "pressable flex w-full items-center justify-between gap-3 rounded-[24px] px-5 text-left disabled:pointer-events-none",
                yearly
                  ? "min-h-[72px] bg-accent text-on-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.45)]"
                  : "min-h-[58px] border border-line bg-fill-strong",
                choosing !== null && choosing !== billing && "opacity-50",
              )}
            >
              <span className="min-w-0">
                <span className="flex items-center gap-2 text-headline font-bold">
                  {plan.label}
                  {choosing === billing ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
                </span>
                {yearly ? <span className="block text-callout font-semibold">Save {SAVING}%</span> : null}
              </span>
              <span className="shrink-0 text-right">
                <span className="block">
                  <span className="num text-title2 font-bold">{plan.price}</span>{" "}
                  <span className="text-callout font-semibold">{plan.per}</span>
                </span>
                {yearly ? <span className="block text-caption">{plan.detail}</span> : null}
              </span>
            </button>
          );
        })}
        <p className="pb-0.5 text-center text-caption text-ink">Renews until you cancel. Cancel any time.</p>
      </div>
    </div>
  );
}
