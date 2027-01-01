"use client";

import { useReducedMotion } from "framer-motion";
import {
  CalendarDays,
  Camera,
  Dumbbell,
  History,
  ListChecks,
  Scale,
  Target,
  TrendingUp,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { DAY_COUNTS_AT, type DayInfo } from "@/lib/day";
import { inHue, type Hue } from "@/lib/habitLook";
import { haptic } from "@/lib/haptics";
import { setTourDue, TOUR_STOP } from "@/lib/tour";

type Stop = {
  /** The tab this stop is on. */
  path: string;
  area: string;
  /** The `data-tour` mark on the part of the page being shown. */
  at: string;
  icon: LucideIcon;
  hue: Hue;
  title: string;
  body: string;
};

type About = {
  day: DayInfo;
  /** Today is the account's first day. Left out over example history, which shows a day well under way. */
  firstDay: boolean;
  hasHabits: boolean;
  hasWorkouts: boolean;
};

function stopsFor({ day, firstDay, hasHabits, hasWorkouts }: About): Stop[] {
  const today = { path: "/", area: "Home" };
  const training = { path: "/training", area: "Training", hue: "train" as const };
  const progress = { path: "/progress", area: "Progress" };
  return [
    {
      ...today,
      at: "day",
      icon: Target,
      hue: "day",
      title: "Your week, a ring a day",
      body: `Training, protein and habits fill today's ring. At ${DAY_COUNTS_AT * 100}% the day counts.${
        firstDay ? " Today, one thing is enough." : ""
      }`,
    },
    {
      ...today,
      at: "food",
      icon: Camera,
      hue: "food",
      title: "Scan what you eat",
      body: "Tap the plus and point the camera at your meal. You get the calories and protein to check, then log.",
    },
    {
      ...today,
      at: "habits",
      icon: ListChecks,
      hue: "habit",
      title: hasHabits ? "Tap a habit when it's done" : "Add a daily habit",
      body: hasHabits
        ? "It fills with colour. Tap again to undo."
        : "Steps, water, an early night. Each one is a single tap a day.",
    },
    {
      ...today,
      at: "workout",
      icon: Dumbbell,
      hue: "train",
      title: !hasWorkouts ? "Your workouts go here" : day.restDay ? "Rest day today" : "Your workout is ready",
      body: !hasWorkouts
        ? "Add one and it shows up on its day."
        : day.restDay
          ? "The next one shows up here on its day."
          : "Press Start and log each set. No time? Tap the card to move or skip it.",
    },
    ...(hasWorkouts
      ? [
          {
            ...training,
            at: "week",
            icon: CalendarDays,
            title: "Your week of training",
            body: "Each day shows what's planned and what's done. Tap a day to look ahead.",
          },
          {
            ...training,
            at: "workout-day",
            icon: History,
            title: day.restDay ? "Rest days are part of the plan" : "Last time's numbers, ready to beat",
            body: day.restDay
              ? "On a training day the workout sits here, with what you lifted last time."
              : "Start here and log each set. What you lifted last time is filled in for you.",
          },
        ]
      : [
          {
            ...training,
            at: "training-empty",
            icon: CalendarDays,
            title: "Your plan lives here",
            body: "Build one from a few questions or make your own. Each workout shows up on its day.",
          },
        ]),
    {
      path: "/diet",
      area: "Diet",
      at: "eaten",
      icon: Utensils,
      hue: "food",
      title: "The day's food, against your goals",
      body: "Calories, protein, carbs and fat fill up as you log. Goals, top right, changes the numbers.",
    },
    {
      path: "/habits",
      area: "Habits",
      at: "habit-list",
      icon: ListChecks,
      hue: "habit",
      title: hasHabits ? "Each habit keeps its own streak" : "Habits and supplements",
      body: hasHabits
        ? "Tick it here or on Today. Tap a habit for its history, or swipe left to delete it."
        : "Add one with the plus, top right. Each keeps its own streak and history.",
    },
    {
      ...progress,
      at: "progress-gym",
      icon: TrendingUp,
      hue: "train",
      title: "See how far you've come",
      body: "Each card opens the detail behind it, muscle by muscle for the gym.",
    },
    {
      ...progress,
      at: "progress-weight",
      icon: Scale,
      hue: "weight",
      title: "Weight, against your goal",
      body: "Log a weigh-in and the line shows where you're heading. That's everything.",
    },
  ];
}

type Box = { left: number; top: number; width: number; height: number };
type Place = { box: Box; y: number };
const PAD = 8;
const GAP = 14;
/** Clear of the status bar and the notch. */
const TOP = 64;
const MOVE_MS = 460;
/** A page that has just opened is still rising into place, so the light follows it a while longer. */
const SETTLE_MS = 700;
/** How long to look for a part before carrying on without lighting anything. */
const MISSING_MS = 1500;
const ease = (t: number) => 1 - Math.pow(1 - t, 4);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * A walk through Today, the plan's three pages and Progress, each stop lighting up one part of the real page. Nothing
 * under it can be tapped. On an account with nothing logged the pages show example
 * history while it runs (see `lib/example.ts`), and say so.
 */
export function Tour({ example, ...about }: About & { example: boolean }) {
  const reduced = useReducedMotion();
  const router = useRouter();
  const pathname = usePathname();
  const stops = stopsFor(about);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const spot = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  // Where the light and the card are now, so the next move starts from there.
  const last = useRef<Place | null>(null);
  const stop = stops[Math.min(index, stops.length - 1)];
  const { at, path } = stop;
  const here = pathname === path;
  const areas = [...new Set(stops.map((s) => s.area))];

  // The first page's own blocks rise into place first; measuring them on the way would miss.
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 650);
    return () => clearTimeout(timer);
  }, []);

  // Each stop opens its own tab.
  useEffect(() => {
    if (!here) router.replace(path);
  }, [here, path, router]);

  // A page that keeps this part off to one side brings it on screen first.
  useLayoutEffect(() => {
    if (ready && here) window.dispatchEvent(new CustomEvent(TOUR_STOP, { detail: at }));
  }, [at, here, ready]);

  useLayoutEffect(() => {
    if (!ready || !here) return;
    const height = () => card.current?.offsetHeight ?? 0;

    const measure = (target: HTMLElement): Place => {
      const r = target.getBoundingClientRect();
      const box = { left: r.left - PAD, top: r.top - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
      const below = box.top + box.height + GAP;
      const above = box.top - GAP - height();
      if (below + height() <= window.innerHeight - 16) return { box, y: below };
      if (above >= 16) return { box, y: above };
      // A part too tall to sit beside keeps its top in the light, which stops short of the card.
      const y = window.innerHeight - height() - 16;
      return { box: { ...box, height: Math.max(96, y - GAP - box.top) }, y };
    };
    // Nothing to light: the whole page dims and the card sits in the middle.
    const unlit = (): Place => ({
      box: { left: window.innerWidth / 2, top: -40, width: 0, height: 0 },
      y: Math.max(16, (window.innerHeight - height()) / 2),
    });
    const place = ({ box, y }: Place) => {
      if (!spot.current || !card.current) return;
      spot.current.style.transform = `translate(${box.left}px, ${box.top}px)`;
      spot.current.style.width = `${box.width}px`;
      spot.current.style.height = `${box.height}px`;
      card.current.style.transform = `translateY(${y}px)`;
      last.current = { box, y };
    };
    const find = () => document.querySelector<HTMLElement>(`[data-tour="${at}"]`);

    const from = last.current;
    const started = performance.now();
    let found: number | null = null;
    let lost = false;
    let frame = 0;
    // Aims at the part's live position, so it stays on it while the page scrolls and settles.
    const step = () => {
      const now = performance.now();
      const target = lost ? null : find();
      if (!target && !lost && now - started < MISSING_MS) {
        frame = requestAnimationFrame(step);
        return;
      }
      if (found === null) {
        found = now;
        lost = !target;
        if (target) {
          // Bring the part into view with room for the card beside it.
          const rect = target.getBoundingClientRect();
          const room = window.innerHeight - height() - GAP * 2 - 24;
          const above = Math.max(TOP, room - rect.height - PAD * 2);
          const top = rect.top + window.scrollY - Math.min(above, 96);
          window.scrollTo({ top: Math.max(0, top), behavior: reduced ? "instant" : "smooth" });
        }
        title.current?.focus({ preventScroll: true });
      }
      const passed = now - found;
      const t = reduced || !from ? 1 : ease(Math.min(passed / MOVE_MS, 1));
      const to = target ? measure(target) : unlit();
      place(
        from
          ? {
              box: {
                left: mix(from.box.left, to.box.left, t),
                top: mix(from.box.top, to.box.top, t),
                width: mix(from.box.width, to.box.width, t),
                height: mix(from.box.height, to.box.height, t),
              },
              y: mix(from.y, to.y, t),
            }
          : to,
      );
      if (passed < MOVE_MS + SETTLE_MS) frame = requestAnimationFrame(step);
    };
    step();
    const onResize = () => {
      const target = find();
      place(target ? measure(target) : unlit());
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, [at, here, ready, reduced]);

  // Ends on Today, with the account's own data back in place of any example.
  const close = useCallback(() => {
    setTourDue(false);
    if (window.location.pathname !== "/") router.replace("/");
    window.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" });
  }, [reduced, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key !== "Tab" || !card.current) return;
      // Keep the keyboard on the card: the page under it is out of reach.
      const buttons = [...card.current.querySelectorAll<HTMLElement>("button")];
      const now = buttons.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      buttons[(now + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  const end = index >= stops.length - 1;
  const Icon = stop.icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      className={cn(
        "fixed inset-0 z-[60] touch-none overflow-hidden transition-opacity duration-300",
        ready ? "opacity-100" : "opacity-0",
      )}
      style={inHue(stop.hue)}
    >
      <div
        ref={spot}
        aria-hidden="true"
        className="absolute left-0 top-0 rounded-[32px] border-2 border-accent transition-[border-color] duration-300"
        style={{ boxShadow: "0 0 0 200vmax rgb(4 6 9 / 0.8)" }}
      />
      <div ref={card} className="absolute inset-x-0 top-0 mx-auto w-full max-w-[430px] px-5">
        <div className="space-y-3.5 rounded-card border border-line-strong bg-raised-2 p-4 shadow-[0_18px_48px_rgb(0_0_0/0.55)]">
          <div key={at} className="fade-in flex items-start gap-3.5">
            <span
              className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-hue"
              aria-hidden="true"
            >
              <Icon className="size-[22px]" strokeWidth={2.3} />
            </span>
            <div className="min-w-0 flex-1" aria-live="polite">
              <p className="text-caption font-semibold text-accent">{stop.area}</p>
              <h2 id="tour-title" ref={title} tabIndex={-1} className="text-headline font-semibold !outline-none">
                {stop.title}
              </h2>
              <p className="pt-0.5 text-callout text-ink-2">{stop.body}</p>
            </div>
          </div>
          {example ? (
            <p className="rounded-full bg-fill px-3 py-1.5 text-center text-caption text-ink-2">
              Example data. It clears when the tour ends.
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            <p className="flex flex-1 items-center gap-1.5">
              <span className="sr-only">
                Step {index + 1} of {stops.length}
              </span>
              {areas.map((area) => (
                <span
                  key={area}
                  aria-hidden="true"
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300",
                    area === stop.area ? "w-5 bg-accent" : "w-1.5 bg-white/25",
                  )}
                />
              ))}
              <span className="num pl-1.5 text-caption text-ink-3" aria-hidden="true">
                {index + 1}/{stops.length}
              </span>
            </p>
            {!end ? (
              <Button size="sm" variant="ghost" onClick={close}>
                Skip
              </Button>
            ) : null}
            <Button
              size="sm"
              className="min-w-[92px] !border-transparent !bg-accent !text-on-hue"
              onClick={() => {
                haptic(end ? "success" : "selection");
                if (end) close();
                else setIndex(index + 1);
              }}
            >
              {end ? "Start" : "Next"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
