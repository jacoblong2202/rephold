"use client";

import { useInView, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ReminderOffer } from "@/components/ReminderOffer";
import { Confetti, type Shot } from "@/components/training/Confetti";
import { cn } from "@/lib/cn";
import { addDays, formatLong, weekdayOf } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import {
  bodyOf,
  desireOf,
  flipsOf,
  historyOf,
  HORIZON_DAYS,
  LASTS,
  noticesOf,
  outlookAt,
  targetsOf,
  type Answers,
} from "@/lib/onboarding";
import { bodyWeightIn } from "@/lib/weight";
import { CountUp } from "./parts";
import { aboutWeight } from "./steps/Close";

// One colour, one job: this is the first screen in onboarding where every part of the app shows up.
const TRAIN = "var(--color-train)";
const WEIGHT = "var(--color-weight)";
const HABIT = "var(--color-habit)";
const FOOD = "var(--color-food)";
const DAY = "var(--color-day)";

type Stat = { key: string; hue: string; from: number; to: number; dp: number; unit?: string; label: string; sub: string };
type Stage = { days: string; title: string; body: string; chips: { hue: string; text: string }[] };

const half = (n: number) => Math.round(n * 2) / 2;
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Everything the screen says, worked out from their answers and the plan. Nothing here is a guess of ours. */
function planOf(a: Answers, today: string) {
  const targets = targetsOf(a, today);
  const body = bodyOf(a);
  const history = historyOf(a);
  const desire = desireOf(a);
  const notices = noticesOf(a);
  const lasts = LASTS.find((l) => l.value === a.lasts);
  const at = (day: number) => outlookAt(a, targets, today, day);
  const end = at(HORIZON_DAYS);
  const habits = a.habits.length;
  const weightAt = (day: number) => {
    const kg = at(day).weightKg;
    return kg === null ? [] : [{ hue: WEIGHT, text: aboutWeight(kg, a.unit) }];
  };
  const workoutsAt = (day: number) => ({ hue: TRAIN, text: plural(at(day).sessions, "workout") });

  const stats: Stat[] = [];
  const lastGo = lasts ? Math.max(1, Math.round(lasts.weeks * a.days.length)) : null;
  stats.push({
    key: "workouts",
    hue: TRAIN,
    from: 0,
    to: end.sessions,
    dp: 0,
    label: "workouts done",
    sub: lastGo !== null && lastGo < end.sessions ? `Your last go got to about ${lastGo}` : `${plural(a.days.length, "day")} a week`,
  });
  if (end.weightKg !== null && body) {
    const from = bodyWeightIn(body.weightKg, a.unit);
    const to = half(bodyWeightIn(end.weightKg, a.unit));
    stats.push({
      key: "weight",
      hue: WEIGHT,
      from,
      to,
      dp: 1,
      unit: a.unit,
      label: "on the scale",
      sub: `${Math.round(Math.abs(to - from) * 10) / 10} ${a.unit} ${to < from ? "down" : "up"} from ${from}`,
    });
  } else {
    stats.push({
      key: "weeks",
      hue: DAY,
      from: 0,
      to: Math.floor(HORIZON_DAYS / 7),
      dp: 0,
      label: "weeks without a restart",
      sub: lasts ? `Your usual is ${lasts.label.toLowerCase()}` : "One after another",
    });
  }
  if (habits > 0) {
    stats.push({
      key: "habits",
      hue: HABIT,
      from: 0,
      to: habits * HORIZON_DAYS,
      dp: 0,
      label: "habits ticked",
      sub: `${habits} a day, every day`,
    });
  }
  if (targets) {
    const grams = targets.protein * HORIZON_DAYS;
    stats.push({
      key: "protein",
      hue: FOOD,
      from: 0,
      to: Math.round((a.unit === "kg" ? grams / 1000 : grams / 453.6) * 10) / 10,
      dp: 1,
      unit: a.unit,
      label: "of protein eaten",
      sub: `${targets.protein} g, every day`,
    });
  }

  // Their usual attempt is the record. The day they pass it gets a stage of its own when it falls early enough.
  const record = lasts ? Math.round(lasts.weeks * 7) + 1 : null;
  const beats = record !== null && record >= 10 && record <= 45;
  const turn = beats ? record : 30;
  const stages: Stage[] = [
    {
      days: "Days 1 to 7",
      title: "Start small",
      body: `${plural(at(7).sessions, "workout")}. On day one, a single tick is enough.`,
      chips: [workoutsAt(7), ...(habits > 0 ? [{ hue: HABIT, text: `${habits * 7} habits` }] : [])],
    },
    beats
      ? {
          days: `Days 8 to ${turn}`,
          title: "Beat your record",
          body: `${formatLong(addDays(today, turn))}. Further than you've ever got. Two freezes a week cover the bad days.`,
          chips: [workoutsAt(turn), ...weightAt(turn)],
        }
      : {
          days: `Days 8 to ${turn}`,
          title: "Make it normal",
          body: "Two freezes a week cover the bad days, so a miss never turns into a restart.",
          chips: [workoutsAt(turn), ...weightAt(turn)],
        },
    {
      days: `Days ${turn + 1} to 60`,
      title: "Watch it work",
      body: "Last time's numbers sit beside every set, so you can see yourself getting stronger.",
      chips: [workoutsAt(60), ...weightAt(60)],
    },
    {
      days: `Days 61 to ${HORIZON_DAYS}`,
      title: "Become it",
      body: `${formatLong(end.date)}. ${desire ? desire.done : "You didn't quit this time"}.${notices ? ` ${notices.line}` : ""}`,
      chips: [
        workoutsAt(HORIZON_DAYS),
        ...weightAt(HORIZON_DAYS),
        ...(habits > 0 ? [{ hue: HABIT, text: `${habits * HORIZON_DAYS} habits` }] : []),
      ],
    },
  ];

  return {
    name: a.name.trim(),
    title: `${HORIZON_DAYS} days to ${desire ? desire.to : "being someone who doesn't quit"}.`,
    date: formatLong(end.date),
    stats,
    zeros: history
      ? [
          { from: history.restarts, label: "restarts", sub: history.times.value === "lost" ? "You'd lost count" : `About ${history.restarts} so far` },
          { from: history.lost, label: "weeks lost", sub: `About ${history.lost} so far` },
        ]
      : [],
    flips: flipsOf(a),
    stages,
  };
}

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const quint = (t: number) => 1 - Math.pow(1 - t, 5);
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

type Phase = "intro" | "page" | "stats" | "rest";

/**
 * The plan, played like the end of a workout: the date, the 90 days filling in, then each number
 * counted big and flown to its place. What changes and the four stages play as they come into
 * view, and the page scrolls itself there unless the person takes over. A tap on Skip, or reduced
 * motion, lands on the finished page. `onReady` brings in the button to the paywall.
 */
export function PlanRevealStep({ answers, today, onReady }: { answers: Answers; today: string; onReady: () => void }) {
  const reduced = useReducedMotion();
  const plan = planOf(answers, today);
  const total = plan.stats.length;

  const [phase, setPhase] = useState<Phase>(reduced ? "rest" : "intro");
  const [wall, setWall] = useState(Boolean(reduced));
  const [landed, setLanded] = useState(reduced ? total : 0);
  const [shot, setShot] = useState<Shot | null>(null);

  const hello = useRef<HTMLParagraphElement>(null);
  const big = useRef<HTMLDivElement>(null);
  const bigN = useRef<HTMLSpanElement>(null);
  const bigU = useRef<HTMLSpanElement>(null);
  const label = useRef<HTMLParagraphElement>(null);
  const date = useRef<HTMLParagraphElement>(null);
  const slots = useRef<(HTMLElement | null)[]>([]);
  const have = useRef<HTMLHeadingElement>(null);
  const not = useRef<HTMLDivElement>(null);
  const change = useRef<HTMLDivElement>(null);
  const how = useRef<HTMLDivElement>(null);

  // The run reads these as it goes, so it starts once and never restarts on a re-render.
  const stats = useRef(plan.stats);
  const ready = useRef(onReady);
  const halt = useRef(() => {});
  useEffect(() => {
    stats.current = plan.stats;
    ready.current = onReady;
  });

  useEffect(() => {
    if (reduced) {
      ready.current();
      return;
    }
    let alive = true;
    let took = false;
    let tapped = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const overlay = () => [hello.current, big.current, label.current, date.current];
    const wait = (ms: number) =>
      new Promise<void>((ok, no) => {
        timers.push(setTimeout(() => (alive ? ok() : no(new Error("stopped"))), ms));
      });
    const fade = (el: HTMLElement | null, on: boolean) =>
      el?.animate({ opacity: on ? 1 : 0 }, { duration: 260, fill: "forwards", easing: EASE });

    /** Runs a number up or down. Each new figure is a tap, thinned to what a phone can play. */
    const count = (el: HTMLElement | null, from: number, to: number, ms: number, dp: number) =>
      new Promise<void>((ok) => {
        const t0 = performance.now();
        let shown = "";
        const step = (now: number) => {
          const t = Math.min(1, (now - t0) / ms);
          const text = (from + (to - from) * quint(t)).toFixed(dp);
          if (el && text !== shown) {
            el.textContent = shown = text;
            if (now - tapped > 55) {
              tapped = now;
              haptic("selection");
            }
          }
          if (t < 1 && alive) requestAnimationFrame(step);
          else ok();
        };
        requestAnimationFrame(step);
      });

    const onTake = () => {
      took = true;
    };
    window.addEventListener("wheel", onTake, { passive: true });
    window.addEventListener("touchmove", onTake, { passive: true });
    const topOf = (el: HTMLElement | null) => (el ? el.getBoundingClientRect().top + window.scrollY : window.scrollY);
    const glide = (top: number, ms: number) =>
      new Promise<void>((ok) => {
        const from = window.scrollY;
        const to = Math.max(0, Math.min(top, document.documentElement.scrollHeight - window.innerHeight));
        const t0 = performance.now();
        const step = (now: number) => {
          const t = Math.min(1, (now - t0) / ms);
          if (took || !alive) return ok();
          window.scrollTo(0, from + (to - from) * inOut(t));
          if (t < 1) requestAnimationFrame(step);
          else ok();
        };
        requestAnimationFrame(step);
      });

    /** One number: counted big on the curtain, then flown to its slot in the grid. */
    const fly = async (i: number) => {
      const stat = stats.current[i];
      const slot = slots.current[i];
      const el = big.current;
      if (!stat || !slot || !el || !bigN.current || !bigU.current || !label.current) return;
      el.style.color = stat.hue;
      bigN.current.textContent = stat.from.toFixed(stat.dp);
      bigU.current.textContent = stat.unit ?? "";
      label.current.textContent = stat.label;
      el.animate(
        [
          { opacity: 0, transform: "scale(0.8)" },
          { opacity: 1, transform: "scale(1)" },
        ],
        { duration: 300, fill: "forwards", easing: EASE },
      );
      fade(label.current, true);
      await count(bigN.current, stat.from, stat.to, 760, stat.dp);
      haptic("medium");
      await wait(260);
      const a = el.getBoundingClientRect();
      const b = slot.getBoundingClientRect();
      const scale = parseFloat(getComputedStyle(slot).fontSize) / parseFloat(getComputedStyle(el).fontSize);
      const dx = b.left + b.width / 2 - (a.left + a.width / 2);
      const dy = b.top + b.height / 2 - (a.top + a.height / 2);
      fade(label.current, false);
      await el.animate([{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) scale(${scale})` }], {
        duration: 520,
        fill: "forwards",
        easing: "cubic-bezier(0.5, 0, 0.2, 1)",
      }).finished;
      if (!alive) throw new Error("stopped");
      setLanded(i + 1);
      haptic("light");
      el.animate({ opacity: 0 }, { duration: 1, fill: "forwards" });
      await wait(160);
    };

    halt.current = () => {
      alive = false;
      timers.forEach(clearTimeout);
      for (const el of overlay()) el?.getAnimations().forEach((a) => a.cancel());
    };

    (async () => {
      try {
        // 1. The date, once the screen has slid in.
        await wait(420);
        fade(hello.current, true);
        await wait(380);
        if (bigN.current) bigN.current.textContent = "0";
        if (label.current) label.current.textContent = "days";
        fade(big.current, true);
        fade(label.current, true);
        await count(bigN.current, 0, HORIZON_DAYS, 1200, 0);
        haptic("medium");
        fade(date.current, true);
        await wait(1100);
        for (const el of overlay()) fade(el, false);
        await wait(260);

        // 2. The page, and the days filling in.
        setPhase("page");
        await wait(460);
        setWall(true);
        await wait(1750);

        // 3. Each number, with the grid low on the screen and the curtain over everything above it.
        await glide(topOf(have.current) - window.innerHeight * 0.46, 700);
        setPhase("stats");
        await wait(380);
        for (let i = 0; i < stats.current.length; i++) await fly(i);
        setPhase("rest");
        setShot({ n: 1, kind: "pop", y: window.innerHeight * 0.42 });
        haptic("success");
        ready.current();
        await wait(1100);

        // 4. The rest plays as it comes into view.
        if (not.current) {
          await glide(topOf(not.current) - 96, 1000);
          await wait(1500);
        }
        await glide(topOf(change.current) - 40, 1000);
        await wait(2700);
        await glide(topOf(how.current) - 28, 1100);
        await wait(1500);
        await glide(Number.MAX_SAFE_INTEGER, 2600);
      } catch (error) {
        // A stop, or an animation cancelled by one. Anything else is a real fault.
        if (alive) throw error;
      }
    })();

    return () => {
      halt.current();
      window.removeEventListener("wheel", onTake);
      window.removeEventListener("touchmove", onTake);
    };
  }, [reduced]);

  const skip = () => {
    halt.current();
    setPhase("rest");
    setWall(true);
    setLanded(total);
    onReady();
  };

  const shown = phase !== "intro";
  const armed = phase === "rest";
  const playing = phase === "intro" || phase === "stats";

  return (
    <>
      <Show on={shown}>
        <div className="space-y-2">
          <p className="text-callout font-semibold text-ink-2">{plan.name ? `${plan.name}, this is your plan` : "This is your plan"}</p>
          <h1 data-step-heading tabIndex={-1} className="text-balance text-title1 font-bold tracking-tight !outline-none">
            {plan.title}
          </h1>
          <p className="text-body text-ink-2">{plan.date}. Here&apos;s how we get you there.</p>
        </div>
      </Show>

      <Show on={shown} delay={140}>
        <section className="material space-y-3 p-4" aria-label={`The next ${HORIZON_DAYS} days`}>
          <p className="flex items-baseline justify-between text-caption text-ink-3">
            <span>Every day between now and then</span>
            <span>
              Day <CountUp value={wall ? HORIZON_DAYS : 1} from={1} duration={1.17} className="num text-headline font-bold text-ink" />
            </span>
          </p>
          <DayWall on={wall} trainingDays={answers.days} today={today} />
          <p className="flex gap-4 text-caption text-ink-2">
            <span className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-[3px] bg-train" />
              Workout
            </span>
            <span className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-[3px] bg-accent/35" />
              Food and habits
            </span>
          </p>
        </section>
      </Show>

      <Show on={shown && wall} delay={900}>
        <h2 ref={have} className="text-title2 font-bold">
          By then you will have
        </h2>
        <dl className="grid grid-cols-2 gap-3 pt-3">
          {plan.stats.map((s, i) => (
            <StatTile key={s.key} lit={i < landed} hue={s.hue} wide={total % 2 === 1 && i === total - 1} label={s.label} sub={s.sub}>
              <span
                ref={(el) => {
                  slots.current[i] = el;
                }}
                className={cn("num inline-block text-[3.25rem] font-bold leading-none", i < landed ? "visible" : "invisible")}
              >
                {s.to.toFixed(s.dp)}
                {s.unit ? <span className="pl-1 text-[0.42em]">{s.unit}</span> : null}
              </span>
            </StatTile>
          ))}
        </dl>
      </Show>

      {plan.zeros.length > 0 ? (
        <div ref={not}>
          <Seen armed={armed}>
            {(on) => (
              <Show on={on}>
                <h2 className="text-title2 font-bold">And you won&apos;t have</h2>
                <dl className="grid grid-cols-2 gap-3 pt-3">
                  {plan.zeros.map((z, i) => (
                    <StatTile key={z.label} lit={on} delay={i * 260} hue={DAY} label={z.label} sub={z.sub}>
                      <span className="num inline-block text-[3.25rem] font-bold leading-none">
                        {on ? <CountUp value={0} from={z.from} duration={0.9} /> : z.from}
                      </span>
                    </StatTile>
                  ))}
                </dl>
              </Show>
            )}
          </Seen>
        </div>
      ) : null}

      <div ref={change}>
        <Seen armed={armed}>
          {(on) => (
            <Show on={on}>
              <h2 className="text-title2 font-bold">What changes</h2>
              <ul className="space-y-2.5 pt-3">
                {plan.flips.map((f, i) => (
                  <Flip key={f.said} on={on} at={reduced ? 0 : 350 + i * 620} said={f.said} flip={f.flip} />
                ))}
              </ul>
            </Show>
          )}
        </Seen>
      </div>

      <div ref={how}>
        <Show on={armed}>
          <h2 className="text-title2 font-bold">How we get you there</h2>
          <Stages
            armed={armed}
            stages={plan.stages}
            onEnd={() => {
              setShot({ n: 2, kind: "cannons" });
              haptic("success");
            }}
          />
          <p className="pt-1 text-center text-caption text-ink-3">An estimate, if you stick to it.</p>
        </Show>
      </div>

      <ReminderOffer />

      {typeof document === "undefined"
        ? null
        : createPortal(
            <>
              {/* The curtain the numbers are counted on: all of the page for the date, the top of it for the rest. */}
              <div
                aria-hidden="true"
                className={cn(
                  "fixed inset-0 z-50 bg-base transition-opacity duration-500 ease-out-quint",
                  phase === "intro" ? "opacity-100" : "pointer-events-none opacity-0",
                )}
              />
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none fixed inset-0 z-50 transition-opacity duration-500 ease-out-quint",
                  phase === "stats" ? "opacity-100" : "opacity-0",
                )}
                style={{
                  background:
                    "linear-gradient(180deg, var(--color-base) 0 38%, color-mix(in oklab, var(--color-base) 86%, transparent) 44%, transparent 53%)",
                }}
              />
              <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[51] mx-auto max-w-[430px]">
                <div
                  className="absolute left-1/2 grid w-[340px] -translate-x-1/2 -translate-y-1/2 justify-items-center gap-1 text-center transition-[top] duration-0"
                  style={{ top: phase === "stats" ? "23%" : "44%" }}
                >
                  <p ref={hello} className="text-body font-semibold text-ink-2 opacity-0">
                    {plan.name ? `${plan.name}, this is your plan` : "This is your plan"}
                  </p>
                  <div ref={big} className="num text-[9.25rem] font-bold leading-[0.9] opacity-0 will-change-transform">
                    <span ref={bigN} />
                    <span ref={bigU} className="pl-1 text-[0.42em]" />
                  </div>
                  <p ref={label} className="text-title2 font-bold opacity-0" />
                  <p ref={date} className="text-body text-ink-2 opacity-0">
                    {plan.date}
                  </p>
                </div>
              </div>
              {playing ? (
                <div className="pointer-events-none fixed inset-x-0 top-0 z-[52] mx-auto flex max-w-[430px] justify-end px-4 pt-[calc(env(safe-area-inset-top)+16px)]">
                  <button
                    type="button"
                    onClick={skip}
                    className="pressable pointer-events-auto min-h-11 rounded-full border border-line bg-fill px-4 text-callout font-semibold text-ink-2"
                  >
                    Skip
                  </button>
                </div>
              ) : null}
              <Confetti shot={shot} />
            </>,
            document.body,
          )}
    </>
  );
}

/** Waits a little below its place, then rises into it. */
function Show({ on, delay = 0, children }: { on: boolean; delay?: number; children: ReactNode }) {
  return (
    <div
      className={cn(
        "transition-[opacity,transform] duration-500 ease-out-quint motion-reduce:transition-none",
        on ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0",
      )}
      style={{ transitionDelay: on ? `${delay}ms` : undefined }}
    >
      {children}
    </div>
  );
}

/** Hands its children whether they have been seen yet. Nothing counts as seen until `armed`. */
function Seen({ armed, children }: { armed: boolean; children: (on: boolean) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  return <div ref={ref}>{children(armed && inView)}</div>;
}

/** Every day between now and then. Workout days take the training colour. */
function DayWall({ on, trainingDays, today }: { on: boolean; trainingDays: number[]; today: string }) {
  return (
    <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-1" aria-hidden="true">
      {Array.from({ length: HORIZON_DAYS }, (_, i) => {
        const trains = trainingDays.includes(weekdayOf(addDays(today, i)));
        const last = i === HORIZON_DAYS - 1;
        return (
          <span
            key={i}
            className={cn(
              "aspect-square rounded-[5px] transition-[transform,background-color] duration-300 ease-out-quint motion-reduce:transition-none",
              !on
                ? "scale-[0.6] bg-white/8"
                : last
                  ? "bg-accent shadow-[0_0_0_3px_rgb(242_241_236/0.22)]"
                  : trains
                    ? "bg-train"
                    : "bg-accent/35",
            )}
            style={{ transitionDelay: on ? `${i * 13}ms` : undefined }}
          />
        );
      })}
    </div>
  );
}

/** A number's place in the grid: faint and empty until its number lands, then lit in its colour. */
function StatTile({
  lit,
  hue,
  wide,
  delay = 0,
  label,
  sub,
  children,
}: {
  lit: boolean;
  hue: string;
  wide?: boolean;
  delay?: number;
  label: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative flex min-h-[132px] flex-col-reverse justify-end gap-0.5 overflow-hidden rounded-card border px-4 pb-4 pt-3.5 transition-[border-color] duration-500",
        wide && "col-span-2",
        lit ? "border-[color-mix(in_oklab,var(--tint)_26%,transparent)] motion-safe:[animation:stat-tile-land_420ms_var(--ease-out-quint)]" : "border-line bg-white/3",
      )}
      style={{ "--tint": hue, animationDelay: `${delay}ms` } as CSSProperties}
    >
      <span
        aria-hidden="true"
        className={cn("tint absolute inset-0 transition-opacity duration-700", lit ? "opacity-100" : "opacity-0")}
        style={{ transitionDelay: `${delay}ms` }}
      />
      <dt className="relative">
        <span className={cn("block text-body font-semibold leading-tight transition-opacity duration-500", lit ? "opacity-100" : "opacity-30")}>
          {label}
        </span>
        <span className={cn("block pt-0.5 text-caption text-ink-2 transition-opacity duration-500", lit ? "opacity-100" : "opacity-0")}>
          {sub}
        </span>
      </dt>
      <dd className="relative" style={{ color: hue }}>
        {children}
      </dd>
    </div>
  );
}

/** A line they picked, struck through, with what is true on day 90 rising under it. */
function Flip({ on, at, said, flip }: { on: boolean; at: number; said: string; flip: string }) {
  return (
    <li className={cn("space-y-1 rounded-tile border bg-fill px-4 pb-4 pt-3.5 transition-colors duration-500", on ? "border-line-strong" : "border-line")}>
      <p
        className={cn(
          "text-callout line-through decoration-2 transition-[color,text-decoration-color] duration-300 motion-reduce:transition-none",
          on ? "text-ink-3 decoration-ink-2" : "text-ink-2 decoration-transparent",
        )}
        style={{ transitionDelay: `${at}ms` }}
      >
        <span className="sr-only">Before: </span>“{said}”
      </p>
      <p
        className={cn(
          "text-balance text-headline font-bold leading-snug transition-[opacity,transform] duration-500 ease-out-quint motion-reduce:transition-none",
          on ? "translate-y-0 opacity-100" : "translate-y-2.5 opacity-0",
        )}
        style={{ transitionDelay: `${at + 290}ms` }}
      >
        {flip}
      </p>
    </li>
  );
}

/**
 * The plan as four stops on a line. Each one waits until it is on screen, and they always land in
 * order: the line reaches it, then it ticks and lights. The last one ends the screen.
 */
function Stages({ armed, stages, onEnd }: { armed: boolean; stages: Stage[]; onEnd: () => void }) {
  const reduced = useReducedMotion();
  const items = useRef<(HTMLLIElement | null)[]>([]);
  /** How many stops the line has reached, and how many have landed. */
  const [reach, setReach] = useState(0);
  const [shown, setShown] = useState(0);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });
  const count = stages.length;

  useEffect(() => {
    if (!armed) return;
    const seen = new Set<Element>();
    const timers: ReturnType<typeof setTimeout>[] = [];
    let at = 0;
    let busy = false;
    const next = () => {
      const li = items.current[at];
      if (busy || !li || !seen.has(li)) return;
      busy = true;
      const index = at;
      setReach(index + 1);
      timers.push(
        setTimeout(
          () => {
            setShown(index + 1);
            at += 1;
            if (at === count) end.current();
            else haptic("light");
            timers.push(
              setTimeout(
                () => {
                  busy = false;
                  next();
                },
                reduced ? 0 : 400,
              ),
            );
          },
          reduced || index === 0 ? 0 : 430,
        ),
      );
    };
    // A stop already scrolled past counts as seen, so a jump to the bottom still plays them all.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting || e.boundingClientRect.top < 0) seen.add(e.target);
        next();
      },
      { threshold: 0.55 },
    );
    for (const li of items.current) if (li) io.observe(li);
    return () => {
      io.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [armed, reduced, count]);

  return (
    <ol className="pt-3">
      {stages.map((s, i) => {
        const on = i < shown;
        const last = i === count - 1;
        return (
          <li
            key={s.days}
            ref={(el) => {
              items.current[i] = el;
            }}
            className={cn("relative pl-[34px]", !last && "pb-3")}
          >
            {!last ? (
              <span aria-hidden="true" className="absolute left-[10px] top-[31px] h-full w-[3px] rounded-full bg-white/10">
                <span
                  className={cn(
                    "block size-full origin-top rounded-full bg-accent transition-transform duration-[430ms] ease-out-quint motion-reduce:transition-none",
                    reach > i + 1 ? "scale-y-100" : "scale-y-0",
                  )}
                />
              </span>
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                "absolute left-0 top-5 grid size-[23px] place-items-center rounded-full border-2 transition-colors duration-300",
                on ? "border-accent bg-accent text-on-accent motion-safe:[animation:stat-tile-land_420ms_var(--ease-out-quint)]" : "border-white/20 bg-raised-2",
              )}
            >
              {on ? <Check className="size-3" strokeWidth={4} /> : null}
            </span>
            <section
              className={cn(
                "space-y-1 rounded-card border px-4 pb-4 pt-3.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] transition-[opacity,transform,border-color,background-color] duration-500 ease-out-quint motion-reduce:transition-none",
                on ? "translate-x-0 opacity-100" : "translate-x-3.5 opacity-30",
                on && last ? "border-accent bg-accent-dim" : "border-line bg-white/[0.045]",
              )}
            >
              <p className="text-caption text-ink-3">{s.days}</p>
              <h3 className="text-title2 font-bold leading-tight">{s.title}</h3>
              <p className="text-callout text-ink-2">{s.body}</p>
              <ul className="flex flex-wrap gap-1.5 pt-1.5">
                {s.chips.map((c) => (
                  <li key={c.text} className="flex items-center gap-1.5 rounded-full bg-fill py-1 pl-2.5 pr-3 text-callout font-semibold">
                    <i className="size-2 rounded-full" style={{ background: c.hue }} />
                    {c.text}
                  </li>
                ))}
              </ul>
            </section>
          </li>
        );
      })}
    </ol>
  );
}
