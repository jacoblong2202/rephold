"use client";

import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlameMark } from "@/components/ui/FlameMark";
import { EASE } from "@/components/ui/motion";
import { cn } from "@/lib/cn";
import { haptic, type Haptic } from "@/lib/haptics";
import { holdPage } from "@/lib/scrollLock";
import { formatClock } from "@/lib/session";
import type { Unit } from "@/lib/units";
import { Confetti, type Shot } from "./Confetti";
import type { SessionStats } from "./SessionSummary";

type Line = {
  /** The slot it flies to: `data-stat` on the summary. */
  key: string;
  label: string;
  value: number;
  format: (n: number) => string;
  /** A record: orange, with the flame. */
  hot?: boolean;
  /** The tap it stops counting with. They get heavier as the numbers get bigger. */
  land: Haptic;
};

const whole = (n: number) => Math.round(n).toLocaleString("en-GB");

/** Bigger numbers take longer to count, up to nearly a second. */
const countTime = (value: number) => Math.min(0.9, 0.32 + Math.log10(value + 1) * 0.2);

/** No more than one tick every 55ms: fast enough to purr, slow enough to feel each one. */
const TICK_MS = 55;
/** How long a number is held, full size, before it leaves for its slot. */
const HOLD_MS = 250;
const FLIGHT = 0.5;

/** In the order of the slots they fill, left to right and top to bottom. */
function linesOf(stats: SessionStats, unit: Unit): Line[] {
  const lines: (Line | null)[] = [
    stats.seconds !== null && stats.seconds >= 60
      ? { key: "time", label: "Time", value: stats.seconds, format: formatClock, land: "light" }
      : null,
    { key: "sets", label: stats.sets === 1 ? "Set" : "Sets", value: stats.sets, format: whole, land: "light" },
    {
      key: "exercises",
      label: stats.exercises.length === 1 ? "Exercise" : "Exercises",
      value: stats.exercises.length,
      format: whole,
      land: "medium",
    },
    stats.reps > 0 ? { key: "reps", label: "Reps", value: stats.reps, format: whole, land: "medium" } : null,
    stats.lifted > 0
      ? { key: "lifted", label: `${unit} lifted`, value: stats.lifted, format: whole, land: "heavy" }
      : null,
    stats.records > 0
      ? {
          key: "records",
          label: stats.records === 1 ? "Record" : "Records",
          value: stats.records,
          format: whole,
          hot: true,
          land: "heavy",
        }
      : null,
  ];
  return lines.filter((l): l is Line => l !== null);
}

/**
 * The moment a workout ends, played over its summary. Each number comes up big in the middle
 * of the screen, is counted with a tick under the thumb for every step, then flies to its
 * slot at the top. When the last one is home the paper goes off and the rest of the page comes
 * up under the numbers. A tap anywhere skips to that. It is never shown to anyone who prefers
 * less motion: they get the finished page.
 */
export function WorkoutComplete({
  stats,
  unit,
  onLand,
  onDone,
}: {
  stats: SessionStats;
  unit: Unit;
  /** A number has reached its slot. */
  onLand: (key: string) => void;
  /** All of them have, or the count was skipped: show the whole page. */
  onDone: () => void;
}) {
  const [lines] = useState(() => linesOf(stats, unit));
  // The number being counted. -1 while the tick has its moment.
  const [step, setStep] = useState(-1);
  // Counted, and on their way to their slots.
  const [flying, setFlying] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const [shot, setShot] = useState<Shot | null>(null);
  // The space under the summary's numbers, where each one is counted.
  const [top, setTop] = useState<number | null>(null);
  const shots = useRef(0);
  const ended = useRef(false);
  const release = useRef<(() => void) | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const fire = useCallback((kind: Shot["kind"], at?: { x: number; y: number }) => {
    setShot({ n: ++shots.current, kind, ...at });
  }, []);

  const finale = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    setOver(true);
    release.current?.();
    delete document.documentElement.dataset.tally;
    haptic("success");
    fire("cannons");
    onDone();
    // One tick for each part of the page as it comes up.
    for (let i = 0; i < 4; i++) timers.current.push(setTimeout(() => haptic("selection"), 240 + i * 110));
  }, [fire, onDone]);

  useEffect(() => {
    release.current = holdPage();
    document.documentElement.dataset.tally = "";
    haptic("success");
    const card = document.querySelector("[data-tally-card]")?.getBoundingClientRect();
    // The tick gets its moment, and its own small burst, before the first number.
    const pop = setTimeout(
      () => fire("pop", card ? { x: card.left + card.width / 2, y: card.top + 52 } : undefined),
      260,
    );
    const start = setTimeout(() => {
      const settled = document.querySelector("[data-tally-card]")?.getBoundingClientRect();
      setTop(settled ? settled.bottom : window.innerHeight * 0.45);
      setStep(0);
    }, 680);
    const waiting = timers.current;
    return () => {
      clearTimeout(pop);
      clearTimeout(start);
      waiting.forEach(clearTimeout);
      release.current?.();
      delete document.documentElement.dataset.tally;
    };
  }, [fire]);

  useEffect(() => {
    if (over) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") finale();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [over, finale]);

  const counted = useCallback((key: string) => {
    setFlying((f) => [...f, key]);
    setStep((s) => s + 1);
  }, []);

  const arrived = useCallback(
    (line: Line, at: { x: number; y: number } | null) => {
      if (ended.current) return;
      haptic(line.hot ? "success" : "light");
      if (line.hot && at) fire("sparks", at);
      setFlying((f) => f.filter((k) => k !== line.key));
      onLand(line.key);
      if (line.key === lines[lines.length - 1].key) timers.current.push(setTimeout(finale, 220));
    },
    [fire, finale, lines, onLand],
  );

  return (
    <>
      <Confetti shot={shot} />
      {over ? null : (
        <div
          className="fixed inset-0 z-[60]"
          onClick={() => {
            haptic("medium");
            finale();
          }}
          aria-hidden="true"
          data-tally=""
        >
          {top === null ? null : (
            <div className="absolute inset-x-0 bottom-0 grid place-items-center pb-16" style={{ top }}>
              {lines.map((line, index) =>
                index === step || flying.includes(line.key) ? (
                  <Flyer key={line.key} line={line} onCounted={counted} onArrive={arrived} />
                ) : null,
              )}
            </div>
          )}
          <p
            className={cn(
              "absolute inset-x-0 text-center text-caption text-ink-3 transition-opacity duration-300",
              step < 0 && "opacity-0",
            )}
            style={{ bottom: "calc(var(--float-bottom) + 10px)" }}
          >
            Tap to skip
          </p>
        </div>
      )}
    </>
  );
}

/**
 * One number's whole journey: it pops up in the middle, counts, takes a beat at full size,
 * then shrinks along a curve onto its slot in the summary. Its label stays behind.
 */
function Flyer({
  line,
  onCounted,
  onArrive,
}: {
  line: Line;
  onCounted: (key: string) => void;
  onArrive: (line: Line, at: { x: number; y: number } | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLSpanElement>(null);
  const count = useMotionValue(0);
  const text = useTransform(count, line.format);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(0.4);
  const opacity = useMotionValue(0);
  // The pop as the count stops, and everything that isn't the number.
  const punch = useMotionValue(1);
  const extras = useMotionValue(1);
  const glow = useMotionValue(0);
  // The callbacks as they are now, so the journey below is set off once and never restarted.
  const calls = useRef({ onCounted, onArrive });
  useEffect(() => {
    calls.current = { onCounted, onArrive };
  });

  useEffect(() => {
    let alive = true;
    let hold: ReturnType<typeof setTimeout> | undefined;
    const runs = [
      animate(scale, 1, { type: "spring", stiffness: 420, damping: 19, delay: 0.1 }),
      animate(opacity, 1, { duration: 0.16, delay: 0.1 }),
      animate(glow, 0.9, { duration: 0.4, delay: 0.1 }),
    ];

    const fly = () => {
      if (!alive) return;
      calls.current.onCounted(line.key);
      const slot = document.querySelector<HTMLElement>(`[data-stat="${line.key}"]`);
      const from = number.current;
      const frame = box.current;
      if (!slot || !from || !frame) return calls.current.onArrive(line, null);
      const to = slot.getBoundingClientRect();
      const now = from.getBoundingClientRect();
      const whole = frame.getBoundingClientRect();
      const k = parseFloat(getComputedStyle(slot).fontSize) / parseFloat(getComputedStyle(from).fontSize);
      const centre = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      const [a, b, c] = [centre(whole), centre(now), centre(to)];
      // The box shrinks about its own middle, and it is the number that has to end up on the slot.
      const dx = c.x - a.x - k * (b.x - a.x);
      const dy = c.y - a.y - k * (b.y - a.y);
      runs.push(
        animate(extras, 0, { duration: 0.14 }),
        animate(glow, 0, { duration: 0.3 }),
        // Across first and up after, so it leaves on a curve rather than a straight line.
        animate(x, dx, { duration: FLIGHT, ease: [0.3, 0, 0.2, 1] }),
        animate(scale, k, { duration: FLIGHT, ease: [0.5, 0, 0.2, 1] }),
        animate(y, dy, {
          duration: FLIGHT,
          ease: [0.6, -0.12, 0.25, 1],
          onComplete: () => {
            if (alive) calls.current.onArrive(line, c);
          },
        }),
      );
    };

    let last = 0;
    let shown = 0;
    runs.push(
      animate(count, line.value, {
        duration: countTime(line.value),
        delay: 0.16,
        ease: [0.3, 0.6, 0.2, 1],
        onUpdate: (v) => {
          const now = performance.now();
          const rounded = Math.round(v);
          if (rounded === shown || now - last < TICK_MS) return;
          shown = rounded;
          last = now;
          haptic("selection");
        },
        onComplete: () => {
          haptic(line.land);
          runs.push(animate(punch, [1, 1.2, 1], { duration: 0.28, ease: EASE }));
          hold = setTimeout(fly, HOLD_MS);
        },
      }),
    );
    return () => {
      alive = false;
      clearTimeout(hold);
      runs.forEach((run) => run.stop());
    };
  }, [line, count, x, y, scale, opacity, punch, extras, glow]);

  return (
    <motion.div
      ref={box}
      className="pointer-events-none col-start-1 row-start-1 flex flex-col items-center"
      style={{ x, y, scale, opacity }}
      data-flyer={line.key}
    >
      <motion.span
        className="absolute left-1/2 top-1/2 -z-10 size-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          opacity: glow,
          background: `radial-gradient(closest-side, color-mix(in oklab, var(${line.hot ? "--color-record" : "--color-accent"}) 30%, transparent), transparent)`,
        }}
      />
      <span className={cn("flex items-baseline gap-2", line.hot && "text-record")}>
        {line.hot ? (
          <motion.span className="self-center" style={{ opacity: extras }}>
            <FlameMark size={56} />
          </motion.span>
        ) : null}
        <motion.span
          ref={number}
          className="num text-[6rem] font-bold leading-none tabular-nums"
          style={{ scale: punch }}
        >
          {text}
        </motion.span>
      </span>
      <motion.span
        className={cn("pt-2 text-headline font-semibold", line.hot ? "text-record" : "text-ink-2")}
        style={{ opacity: extras }}
      >
        {line.label}
      </motion.span>
    </motion.div>
  );
}
