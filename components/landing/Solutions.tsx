"use client";

import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { Check, Droplet, Flame, Footprints, Moon, Pill, Snowflake } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { EASE } from "@/components/ui/motion";
import { cn } from "@/lib/cn";
import { inHue, tint, type Hue } from "@/lib/habitLook";

/**
 * What RepHold does about each thing that gets in the way. Each card takes the colour of its
 * part of the app, strikes the old line through as it comes into view, and plays one small
 * piece of the app once. Every figure is an example on an example screen.
 */
const SOLUTIONS: { hue: Hue; pain: string; title: string; body: string; visual: (on: boolean) => ReactNode }[] = [
  {
    hue: "train",
    pain: "Three good weeks, then it fades.",
    title: "See yourself getting stronger.",
    body: "Last time's weight sits beside every set, and a record is marked the moment you beat it.",
    visual: (on) => <Sets on={on} />,
  },
  {
    hue: "day",
    pain: "One missed day and the week is gone.",
    title: "A day counts at 80%.",
    body: "Get most of it done and the streak steps up. Miss a day and a freeze covers it. You get two a week.",
    visual: (on) => <Week on={on} />,
  },
  {
    hue: "food",
    pain: "Logging a meal takes longer than eating it.",
    title: "Photograph the plate.",
    body: "Calories and protein are estimated from the photo. Add a detail if it missed something, and it's logged.",
    visual: (on) => <Plate on={on} />,
  },
  {
    hue: "habit",
    pain: "Three apps and a notes page to hold it together.",
    title: "One screen for all of it.",
    body: "Training, food and habits sit on Today. Creatine, steps and sleep are ticks in the same list.",
    visual: (on) => <Habits on={on} />,
  },
];

export function Solutions() {
  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {SOLUTIONS.map((s, i) => (
        <Solution key={s.title} index={i} {...s} />
      ))}
    </ul>
  );
}

function Solution({
  hue,
  pain,
  title,
  body,
  visual,
  index,
}: (typeof SOLUTIONS)[number] & { index: number }) {
  const ref = useRef<HTMLLIElement>(null);
  const on = useInView(ref, { once: true, amount: 0.45 });
  return (
    <motion.li
      ref={ref}
      className="material tint flex flex-col gap-6 p-6 sm:p-7"
      style={{ ...tint(hue === "day" ? "glow" : hue), ...inHue(hue) }}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.7, ease: EASE, delay: (index % 2) * 0.08 }}
    >
      <div className="space-y-2">
        <p className="relative inline-block text-callout text-ink-3">
          {pain}
          <motion.span
            aria-hidden="true"
            className="absolute inset-x-0 top-1/2 h-px origin-left bg-ink-2"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: on ? 1 : 0 }}
            transition={{ duration: 0.5, ease: EASE, delay: 0.25 }}
          />
        </p>
        <h3 className="text-title2 font-bold tracking-tight sm:text-[1.75rem]">{title}</h3>
        <p className="max-w-[42ch] text-body text-ink-2">{body}</p>
      </div>
      <div className="mt-auto rounded-tile border border-line bg-black/25 p-4" role="img" aria-label="Example from the app">
        {visual(on)}
      </div>
    </motion.li>
  );
}

/** One part of a visual arriving in its turn. */
function Step({ on, at, className, children }: { on: boolean; at: number; className?: string; children?: ReactNode }) {
  return (
    <motion.span
      className={className}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={on ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.6 }}
      transition={{ duration: 0.32, ease: [0.34, 1.56, 0.64, 1], delay: at }}
    >
      {children}
    </motion.span>
  );
}

function CountUp({ to, on, delay = 0 }: { to: number; on: boolean; delay?: number }) {
  const reduce = useReducedMotion();
  const value = useMotionValue(0);
  const text = useTransform(value, (n) => Math.round(n).toLocaleString("en-GB"));
  useEffect(() => {
    if (!on) return;
    if (reduce) {
      value.set(to);
      return;
    }
    const controls = animate(value, to, { duration: 1.1, ease: EASE, delay });
    return () => controls.stop();
  }, [on, to, delay, reduce, value]);
  return <motion.span>{text}</motion.span>;
}

const SETS = [
  { last: "80 × 8", now: "80 × 8" },
  { last: "80 × 7", now: "80 × 8" },
  { last: "80 × 6", now: "82.5 × 6", record: true },
];

function Sets({ on }: { on: boolean }) {
  return (
    <div aria-hidden="true">
      <div className="flex items-baseline justify-between pb-2">
        <p className="text-callout font-semibold">Bench press</p>
        <p className="text-caption text-ink-3">Last time · Today</p>
      </div>
      <ul className="space-y-1.5">
        {SETS.map((set, i) => (
          <li
            key={i}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-control px-3",
              set.record ? "bg-record-dim" : "bg-fill",
            )}
          >
            <span className="num w-4 text-callout font-semibold text-ink-3">{i + 1}</span>
            <span className="num flex-1 text-callout text-ink-3">{set.last} kg</span>
            {set.record ? (
              <Step on={on} at={0.5 + i * 0.28} className="flex items-center text-record">
                <Flame className="size-4 fill-record/30" />
              </Step>
            ) : null}
            <span className={cn("num text-headline font-bold", set.record && "text-record")}>{set.now} kg</span>
            <Step
              on={on}
              at={0.4 + i * 0.28}
              className={cn("grid size-6 place-items-center rounded-full", set.record ? "bg-record" : "bg-accent")}
            >
              <Check className="size-3.5 text-on-accent" strokeWidth={3.5} />
            </Step>
          </li>
        ))}
      </ul>
    </div>
  );
}

const WEEK = ["done", "done", "frozen", "done", "today", "rest", "rest"] as const;

function Week({ on }: { on: boolean }) {
  const r = 13;
  const c = 2 * Math.PI * r;
  return (
    <div aria-hidden="true">
      <ol className="grid grid-cols-7">
        {WEEK.map((state, i) => (
          <li key={i} className="flex flex-col items-center gap-2">
            <span className="text-caption font-semibold text-ink-3">{"MTWTFSS"[i]}</span>
            <span className="grid size-[30px] place-items-center">
              {state === "done" ? (
                <Step on={on} at={0.3 + i * 0.14} className="grid size-[30px] place-items-center rounded-full bg-accent">
                  <Check className="size-4 text-on-accent" strokeWidth={3.5} />
                </Step>
              ) : state === "frozen" ? (
                <Step
                  on={on}
                  at={0.3 + i * 0.14}
                  className="grid size-[30px] place-items-center rounded-full border-2 border-line-strong text-ink-2"
                >
                  <Snowflake className="size-3.5" />
                </Step>
              ) : state === "today" ? (
                <svg width="30" height="30" viewBox="0 0 30 30" className="-rotate-90">
                  <circle cx="15" cy="15" r={r} fill="none" strokeWidth="4" stroke="rgb(255 255 255 / 0.16)" />
                  <motion.circle
                    cx="15"
                    cy="15"
                    r={r}
                    fill="none"
                    strokeWidth="4"
                    strokeLinecap="round"
                    stroke="var(--color-accent)"
                    strokeDasharray={c}
                    initial={{ strokeDashoffset: c }}
                    animate={{ strokeDashoffset: on ? c * 0.2 : c }}
                    transition={{ duration: 0.9, ease: EASE, delay: 0.95 }}
                  />
                </svg>
              ) : (
                <span className="size-1.5 rounded-full bg-white/25" />
              )}
            </span>
          </li>
        ))}
      </ol>
      <div className="flex items-baseline justify-between pt-4">
        <p className="flex items-baseline gap-1.5">
          <span className="num text-title2 font-bold leading-none">
            <CountUp to={80} on={on} delay={0.95} />%
          </span>
          <span className="text-callout text-ink-2">Today counts</span>
        </p>
        <p className="flex items-center gap-1.5">
          <Flame className="size-5 fill-streak/25 text-streak" strokeWidth={2.2} />
          <span className="num text-title2 font-bold leading-none">38</span>
          <span className="text-callout text-ink-2">days</span>
        </p>
      </div>
    </div>
  );
}

const MACROS = [
  { label: "kcal", to: 620, share: 0.62, tone: "bg-accent" },
  { label: "g protein", to: 40, share: 0.8, tone: "bg-protein" },
  { label: "g carbs", to: 58, share: 0.55, tone: "bg-carbs" },
  { label: "g fat", to: 22, share: 0.4, tone: "bg-fat" },
];

function Plate({ on }: { on: boolean }) {
  return (
    <div aria-hidden="true">
      <div className="flex items-baseline justify-between pb-3">
        <p className="text-callout font-semibold">Salmon and rice</p>
        <p className="text-caption text-ink-3">From a photo</p>
      </div>
      <ul className="grid grid-cols-4 gap-3">
        {MACROS.map((m, i) => (
          <li key={m.label} className="space-y-1.5">
            <p className="num text-title2 font-bold leading-none">
              <CountUp to={m.to} on={on} delay={0.3 + i * 0.12} />
            </p>
            <p className="text-caption text-ink-2">{m.label}</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <motion.div
                className={cn("h-full rounded-full", m.tone)}
                initial={{ width: 0 }}
                animate={{ width: on ? `${m.share * 100}%` : 0 }}
                transition={{ duration: 0.8, ease: EASE, delay: 0.3 + i * 0.12 }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const ROWS = [
  { name: "Creatine", icon: Pill, days: [1, 1, 1, 1, 1, 1, 1] },
  { name: "10,000 steps", icon: Footprints, days: [1, 1, 0, 1, 1, 1, 1] },
  { name: "2 litres of water", icon: Droplet, days: [1, 0, 1, 1, 1, 0, 1] },
  { name: "In bed by 11", icon: Moon, days: [0, 1, 1, 0, 1, 1, 1] },
];

function Habits({ on }: { on: boolean }) {
  return (
    <ul className="space-y-2.5" aria-hidden="true">
      {ROWS.map(({ name, icon: Icon, days }, row) => (
        <li key={name} className="flex items-center gap-3">
          <Icon className="size-[18px] shrink-0 text-accent" />
          <span className="min-w-0 flex-1 truncate text-callout font-semibold">{name}</span>
          <span className="flex gap-1">
            {days.map((done, i) => (
              <motion.span
                key={i}
                className={cn("size-4 rounded-[5px]", done ? "bg-accent" : "bg-accent/20")}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={on ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.4 }}
                transition={{ duration: 0.3, ease: EASE, delay: 0.3 + row * 0.1 + i * 0.05 }}
              />
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}
