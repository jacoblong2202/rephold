"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Camera,
  ChartNoAxesColumn,
  Check,
  CircleUserRound,
  Droplet,
  Dumbbell,
  Flame,
  Footprints,
  ListChecks,
  Moon,
  Pill,
  RotateCcw,
  Sun,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Spinner } from "@/components/ui/Button";
import { EASE, RollingNumber } from "@/components/ui/motion";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { cn } from "@/lib/cn";
import { inHue, tint } from "@/lib/habitLook";

/**
 * The Today screen, small, with an example day on it. It plays itself once when it comes
 * into view: two habits ticked, a meal scanned, and the day counts. After that, or from the
 * first touch, it is the visitor's to tap. Nothing here is saved or sent anywhere.
 *
 * The sum is the app's own (`computeDay`): the average of food and habits on a rest day,
 * and the day counts at 80%.
 */
const HABITS: { name: string; note: string; icon: LucideIcon }[] = [
  { name: "Creatine", note: "5 g", icon: Pill },
  { name: "2 litres of water", note: "Any time", icon: Droplet },
  { name: "10,000 steps", note: "Any time", icon: Footprints },
  { name: "In bed by 11", note: "Evening", icon: Moon },
];
const MEALS = [
  { kcal: 620, protein: 40 },
  { kcal: 420, protein: 30 },
];
const KCAL_GOAL = 2500;
const PROTEIN_GOAL = 160;
const STREAK = 37;
const COUNTS_AT = 0.8;

type Day = { ticked: boolean[]; meals: number };
const START: Day = { ticked: [true, false, false, false], meals: 0 };
const END: Day = { ticked: [true, true, true, false], meals: 1 };

type Target = number | "scan";

const TABS = [
  { label: "Today", icon: Sun },
  { label: "Training", icon: Dumbbell },
  { label: "Diet", icon: Utensils },
  { label: "Habits", icon: ListChecks },
  { label: "Progress", icon: ChartNoAxesColumn },
];

export function PhoneDemo({ play }: { play: boolean }) {
  const reduce = useReducedMotion();
  const [day, setDay] = useState(START);
  const [tap, setTap] = useState<Target | null>(null);
  const [scanning, setScanning] = useState(false);
  const [run, setRun] = useState(0);
  const script = useRef<number[]>([]);
  const scanTimer = useRef<number | undefined>(undefined);

  const stop = useCallback(() => {
    script.current.forEach((t) => window.clearTimeout(t));
    script.current = [];
    setTap(null);
  }, []);

  const toggle = (i: number) =>
    setDay((d) => ({ ...d, ticked: d.ticked.map((on, n) => (n === i ? !on : on)) }));

  const scan = useCallback(() => {
    setScanning(true);
    scanTimer.current = window.setTimeout(() => {
      setScanning(false);
      setDay((d) => ({ ...d, meals: Math.min(d.meals + 1, MEALS.length) }));
    }, 1000);
  }, []);

  useEffect(() => {
    if (!play) return;
    const at = (ms: number, fn: () => void) => script.current.push(window.setTimeout(fn, ms));
    if (reduce) {
      // Nothing moves by itself: the finished day is simply there.
      at(0, () => setDay(END));
      return stop;
    }
    const press = (ms: number, target: Target, then: () => void) => {
      at(ms, () => setTap(target));
      at(ms + 340, then);
      at(ms + 620, () => setTap(null));
    };
    press(1100, 2, () => toggle(2));
    press(2300, 1, () => toggle(1));
    press(3700, "scan", scan);
    return stop;
  }, [play, run, reduce, scan, stop]);

  useEffect(() => () => window.clearTimeout(scanTimer.current), []);

  const replay = () => {
    stop();
    window.clearTimeout(scanTimer.current);
    setScanning(false);
    setDay(START);
    setRun((n) => n + 1);
  };

  const eaten = MEALS.slice(0, day.meals);
  const kcal = 1440 + eaten.reduce((sum, m) => sum + m.kcal, 0);
  const protein = 105 + eaten.reduce((sum, m) => sum + m.protein, 0);
  const done = day.ticked.filter(Boolean).length;
  const progress = (Math.min(protein / PROTEIN_GOAL, 1) + done / HABITS.length) / 2;
  const pct = Math.round(progress * 100);
  const counts = progress >= COUNTS_AT;
  const full = progress >= 1;
  const streak = STREAK + (counts ? 1 : 0);

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        className="relative [--s:0.78] sm:[--s:0.84]"
        style={{ width: "calc(390px * var(--s))", height: "calc(800px * var(--s))" }}
      >
        {/* Drawn at the app's own 390px and scaled, so every size inside is the real one. */}
        <div
          role="group"
          aria-label="An example Today screen. It can be tapped; nothing is saved."
          onPointerDownCapture={stop}
          onKeyDownCapture={stop}
          className="absolute left-0 top-0 h-[800px] w-[390px] origin-top-left overflow-hidden rounded-[56px] border border-line-strong bg-base shadow-[0_0_0_10px_rgb(255_255_255/0.035),0_50px_100px_-20px_rgb(0_0_0/0.8),inset_0_1px_0_rgb(255_255_255/0.2)]"
          style={{ transform: "scale(var(--s))" }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(115% 46% at 4% -8%, color-mix(in oklab, var(--color-glow) 34%, transparent), transparent 66%), radial-gradient(80% 40% at 104% 12%, color-mix(in oklab, var(--color-glow) 24%, transparent), transparent 70%)",
            }}
          />

          <div className="relative flex flex-col gap-3 px-5 pt-9">
            <header className="flex items-end justify-between pb-2 pt-2">
              <div>
                <p className="text-callout font-medium text-ink-2">Wednesday</p>
                <p className="text-title1 font-bold tracking-tight">Today</p>
              </div>
              <span className="mb-0.5 grid size-11 place-items-center rounded-full border border-line bg-fill" aria-hidden="true">
                <CircleUserRound className="size-[22px]" />
              </span>
            </header>

            {/* The week */}
            <section className="material tint px-2.5 pb-3.5 pt-2.5" style={{ ...tint("glow"), ...inHue("day") }}>
              <ol className="grid grid-cols-7 gap-0.5" aria-hidden="true">
                {["M", "T", "W", "T", "F", "S", "S"].map((letter, i) => (
                  <li
                    key={i}
                    className={cn(
                      "flex h-[66px] flex-col items-center justify-center gap-1.5 rounded-[18px] border",
                      i === 2 ? "border-line-strong bg-fill-strong" : "border-transparent",
                    )}
                  >
                    <span className={cn("text-caption font-semibold", i === 2 ? "text-accent" : "text-ink-3")}>{letter}</span>
                    {i < 2 || (i === 2 && counts) ? (
                      <span className="relative grid size-[30px] place-items-center rounded-full bg-accent">
                        <Check key={String(i === 2)} className="pop-in size-4 text-on-accent" strokeWidth={3.5} />
                        {i === 2 && !reduce ? (
                          <motion.span
                            className="absolute -inset-0.5 rounded-full border-2 border-accent"
                            initial={{ scale: 1, opacity: 0.8 }}
                            animate={{ scale: 2.1, opacity: 0 }}
                            transition={{ duration: 0.9, ease: EASE }}
                          />
                        ) : null}
                      </span>
                    ) : i === 2 ? (
                      <ProgressRing
                        value={progress}
                        size={30}
                        stroke={4}
                        track="color-mix(in oklab, var(--color-accent) 28%, transparent)"
                      />
                    ) : (
                      <span className="grid size-[30px] place-items-center">
                        <span className="size-1.5 rounded-full bg-white/25" />
                      </span>
                    )}
                  </li>
                ))}
              </ol>
              <div className="flex items-center justify-between gap-3 px-2 pt-2.5" aria-live="polite">
                <p className="flex min-w-0 items-baseline gap-1.5">
                  {counts ? (
                    <Check className="pop-in size-5 shrink-0 self-center text-accent" strokeWidth={3} aria-hidden="true" />
                  ) : null}
                  {!full ? (
                    <span className="num text-title2 font-bold leading-none">
                      <RollingNumber value={pct} />%
                    </span>
                  ) : null}
                  <span className="truncate text-callout text-ink-2">
                    {full ? "Today done" : counts ? "Today counts" : "done, counts at 80%"}
                  </span>
                </p>
                <p className="flex shrink-0 items-center gap-1.5">
                  <Flame key={streak} className="pop-in size-5 fill-streak/25 text-streak" strokeWidth={2.2} aria-hidden="true" />
                  <span className="num text-title2 font-bold leading-none">
                    <span key={streak} className="step-in">
                      {streak}
                    </span>
                  </span>
                  <span className="text-callout text-ink-2">days</span>
                </p>
              </div>
            </section>

            {/* Food */}
            <section className="material tint flex flex-col gap-3.5 p-4" style={{ ...tint("food"), ...inHue("food") }}>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p>
                    <RollingNumber value={kcal} className="num block text-title1 font-bold leading-none" />
                    <span className="block pt-1 text-caption text-ink-2">of 2,500 kcal</span>
                  </p>
                  <Meter share={kcal / KCAL_GOAL} />
                </div>
                <div className="space-y-2">
                  <p>
                    <span className="num block text-title1 font-bold leading-none">
                      <RollingNumber value={protein} /> g
                    </span>
                    <span className="block pt-1 text-caption text-ink-2">of 160 g protein</span>
                  </p>
                  <Meter share={protein / PROTEIN_GOAL} />
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={scan}
                  disabled={scanning || day.meals >= MEALS.length}
                  className="pressable relative inline-flex min-h-[52px] flex-[1.7] items-center justify-center gap-2 rounded-control bg-cta px-2 font-semibold text-on-cta shadow-[inset_0_1px_0_rgb(255_255_255/0.4)] disabled:opacity-60"
                >
                  {scanning ? <Spinner /> : <Camera className="size-[18px]" aria-hidden="true" />}
                  {scanning ? "Working it out" : day.meals >= MEALS.length ? "Scanned" : "Scan food"}
                  <Ghost on={tap === "scan"} dark />
                </button>
                <span className="inline-flex min-h-[52px] flex-1 items-center justify-center rounded-control border border-line bg-fill-strong px-2 font-semibold" aria-hidden="true">
                  Log food
                </span>
              </div>
            </section>

            {/* Habits */}
            <section className="space-y-2.5 pt-1.5">
              <div className="flex items-baseline justify-between px-1">
                <p className="text-headline font-semibold">Habits</p>
                <p className="num text-callout text-ink-2">
                  {done} of {HABITS.length} done
                </p>
              </div>
              <ul className="grid grid-cols-2 gap-2.5">
                {HABITS.map(({ name, note, icon: Icon }, i) => {
                  const checked = day.ticked[i];
                  return (
                    <li
                      key={name}
                      className={cn(
                        "material tint relative overflow-hidden !rounded-tile transition-[border-color] duration-300",
                        checked && "!border-accent/60",
                      )}
                      style={{ ...inHue("habit"), ...tint("habit") }}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 origin-left transition-transform duration-500 ease-out-quint motion-reduce:transition-none"
                        style={{
                          transform: `scaleX(${checked ? 1 : 0})`,
                          background:
                            "linear-gradient(135deg, color-mix(in oklab, var(--color-accent) 40%, transparent), color-mix(in oklab, var(--color-accent) 20%, transparent))",
                        }}
                      />
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        aria-label={`${name}, ${note}`}
                        onClick={() => toggle(i)}
                        className="pressable relative flex min-h-[92px] w-full flex-col justify-between gap-2 rounded-tile p-3 text-left"
                      >
                        <span className="flex w-full items-center justify-between">
                          <Icon className="size-[22px] text-accent" aria-hidden="true" />
                          <span
                            className={cn(
                              "grid size-7 place-items-center rounded-full transition-colors duration-300",
                              checked ? "bg-accent text-on-hue" : "border-2 border-accent/50",
                            )}
                            aria-hidden="true"
                          >
                            {checked ? <Check className="pop-in size-4" strokeWidth={3.5} /> : null}
                          </span>
                        </span>
                        <span className="block min-w-0">
                          <span className="block text-callout font-semibold leading-tight">{name}</span>
                          <span className="num block pt-0.5 text-caption text-ink-2">{note}</span>
                        </span>
                        <Ghost on={tap === i} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* The cards the tab bar sits over */}
            <div className="grid grid-cols-2 gap-3" aria-hidden="true">
              <div className="material tint space-y-3 p-4" style={tint("train")}>
                <p className="text-headline font-semibold">Workout</p>
                <p className="text-title2 font-semibold tracking-tight">Rest day</p>
              </div>
              <div className="material tint space-y-3 p-4" style={tint("weight")}>
                <p className="text-headline font-semibold">Weight</p>
                <p className="num text-title1 font-bold leading-none">72.4</p>
              </div>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-4 px-4" aria-hidden="true">
            <ul className="glass grid grid-cols-5 gap-0.5 rounded-full p-1.5">
              {TABS.map(({ label, icon: Icon }, i) => (
                <li
                  key={label}
                  className={cn(
                    "flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-full",
                    i === 0 ? "bg-white/[0.13] text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]" : "text-ink-2",
                  )}
                >
                  <Icon className="size-[22px]" strokeWidth={i === 0 ? 2.4 : 2} />
                  <span className="text-[0.6875rem] font-semibold leading-none">{label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 text-caption text-ink-3">
        <span>An example day. Tap anything.</span>
        <button
          type="button"
          onClick={replay}
          className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-semibold text-ink-2 hover:text-ink"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Play again
        </button>
      </div>
    </div>
  );
}

function Meter({ share }: { share: number }) {
  return (
    <div className="h-3 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
      <motion.div
        className="h-full rounded-full bg-accent"
        initial={false}
        animate={{ width: `${Math.min(share, 1) * 100}%` }}
        transition={{ duration: 0.45, ease: EASE }}
      />
    </div>
  );
}

/** The demo's own finger: a soft dot that lands on whatever it is about to press. */
function Ghost({ on, dark = false }: { on: boolean; dark?: boolean }) {
  return (
    <AnimatePresence>
      {on ? (
        <motion.span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute left-1/2 top-1/2 -ml-7 -mt-7 size-14 rounded-full",
            dark ? "bg-black/25" : "bg-white/35",
          )}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 1.25, opacity: 0 }}
          transition={{ duration: 0.3, ease: EASE }}
        />
      ) : null}
    </AnimatePresence>
  );
}
