"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { nextStreakBadge } from "@/lib/badges";
import { haptic } from "@/lib/haptics";

const EASE = [0.22, 1, 0.36, 1] as const;
/** When the flame catches (a new streak) or surges (another day), and the number steps up. */
const CATCH_AT = 0.7;

// The app's flame, as in FlameMark, drawn on a 24 by 24 grid.
const OUTER =
  "M12.4 1.8c.5 3.3 2.4 5 4 7.1 1.6 2 2.8 4 2.8 6.4a7.2 7.2 0 0 1-14.4 0c0-2.2.9-4.1 2.3-5.6.3 1.4 1 2.4 2 2.9-.3-4.3.8-8.1 3.3-10.8z";
const CORE = "M12.1 12.4c.3 1.6 1.4 2.4 2.1 3.4.5.7.8 1.4.8 2.2a3 3 0 0 1-6 0c0-2 1.8-3.2 3.1-5.6z";

/** Embers that lift off the flame: where each starts, how far it drifts, how big, how long, how late. */
const EMBERS = [
  { x: -38, drift: -26, size: 5, time: 1.9, wait: 0.0 },
  { x: 24, drift: 30, size: 4, time: 2.3, wait: 0.25 },
  { x: -10, drift: 12, size: 6, time: 1.7, wait: 0.5 },
  { x: 44, drift: 18, size: 3, time: 2.6, wait: 0.1 },
  { x: -52, drift: -10, size: 3, time: 2.4, wait: 0.7 },
  { x: 8, drift: -34, size: 4, time: 2.0, wait: 0.9 },
  { x: -24, drift: 40, size: 3, time: 2.8, wait: 0.4 },
  { x: 34, drift: -22, size: 5, time: 1.8, wait: 1.1 },
  { x: -4, drift: 6, size: 3, time: 2.2, wait: 1.3 },
  { x: 56, drift: 34, size: 4, time: 2.5, wait: 0.6 },
  { x: -60, drift: -38, size: 4, time: 2.1, wait: 1.0 },
  { x: 16, drift: -8, size: 6, time: 1.6, wait: 1.5 },
];
/** Sparks thrown out the moment it catches. */
const SPARKS = Array.from({ length: 16 }, (_, i) => {
  const angle = -Math.PI / 2 + ((i - 7.5) / 16) * Math.PI * 1.5;
  const reach = 120 + ((i * 37) % 60);
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, size: 3 + (i % 3) };
});

/** The moment a day starts to count: the fire catches or climbs, and the streak steps up. */
export function DayComplete({
  open,
  full,
  streak,
  onClose,
}: {
  open: boolean;
  /** Everything is done, rather than enough for the day to count. */
  full: boolean;
  streak: number;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>{open ? <Moment full={full} streak={streak} onClose={onClose} /> : null}</AnimatePresence>
  );
}

function Moment({ full, streak, onClose }: { full: boolean; streak: number; onClose: () => void }) {
  const reduce = useReducedMotion();
  /** Day one: the fire is lit from nothing. After that it is already burning and climbs. */
  const first = streak <= 1;
  // Start on yesterday's number, then step up to today's.
  const [shown, setShown] = useState(reduce ? streak : Math.max(streak - 1, 0));
  const caught = shown === streak;
  const next = nextStreakBadge(streak);

  useEffect(() => {
    haptic("light");
    const step = setTimeout(() => {
      setShown(streak);
      haptic("success");
    }, CATCH_AT * 1000);
    const close = setTimeout(onClose, 4600);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(step);
      clearTimeout(close);
      document.removeEventListener("keydown", onKey);
    };
  }, [streak, onClose]);

  const title = first ? "Streak started" : full ? "Day complete" : "Streak extended";
  const line = first
    ? "Log a meal or a workout tomorrow to keep it burning."
    : next
      ? `${next - streak} more ${next - streak === 1 ? "day" : "days"} to your next badge.`
      : "Every streak badge earned. Keep it burning.";

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${title}. ${streak} day streak.`}
      className="fixed inset-0 z-[70] grid place-items-center overflow-hidden bg-base/85 backdrop-blur-xl"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      onClick={onClose}
    >
      {/* The light the fire throws on the room. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[42%] size-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: "radial-gradient(closest-side, rgb(255 122 46 / 0.42), rgb(255 90 46 / 0.14) 55%, transparent)" }}
        initial={{ opacity: reduce ? 1 : first ? 0 : 0.45, scale: reduce ? 1 : 0.6 }}
        animate={
          reduce
            ? { opacity: 1, scale: 1 }
            : caught
              ? { opacity: [0.7, 1, 0.82, 1], scale: [0.9, 1.08, 1, 1.05] }
              : { opacity: first ? 0.12 : 0.45, scale: 0.6 }
        }
        transition={caught && !reduce ? { duration: 2.4, ease: "easeInOut", repeat: Infinity, repeatType: "mirror" } : { duration: 0.5 }}
      />

      <div className="relative flex flex-col items-center gap-6 px-8 text-center">
        <div className="relative grid size-[220px] place-items-end justify-items-center">
          {/* The ring of heat that goes out as it catches. */}
          {!reduce && caught ? (
            <motion.span
              aria-hidden="true"
              className="absolute left-1/2 top-[58%] size-40 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#ffb35c]"
              initial={{ scale: 0.3, opacity: 0.9 }}
              animate={{ scale: 2.6, opacity: 0 }}
              transition={{ duration: 0.9, ease: EASE }}
            />
          ) : null}

          {!reduce && caught
            ? SPARKS.map((s, i) => (
                <motion.span
                  key={`s${i}`}
                  aria-hidden="true"
                  className="absolute left-1/2 top-[62%] rounded-full bg-[#ffd98a]"
                  style={{ width: s.size, height: s.size, boxShadow: "0 0 8px 1px rgb(255 154 77 / 0.9)" }}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                  animate={{ x: s.x, y: s.y + 40, opacity: 0, scale: 0.3 }}
                  transition={{ duration: 0.85 + (i % 4) * 0.12, ease: EASE }}
                />
              ))
            : null}

          {!reduce && caught
            ? EMBERS.map((e, i) => (
                <motion.span
                  key={`e${i}`}
                  aria-hidden="true"
                  className="absolute bottom-[34%] left-1/2 rounded-full bg-[#ffb35c]"
                  style={{ width: e.size, height: e.size, marginLeft: e.x, boxShadow: "0 0 10px 2px rgb(255 122 46 / 0.75)" }}
                  initial={{ y: 0, x: 0, opacity: 0 }}
                  animate={{ y: -230, x: e.drift, opacity: [0, 1, 0.8, 0], scale: [1, 1, 0.4] }}
                  transition={{ duration: e.time, delay: 0.15 + e.wait, ease: "easeOut", repeat: Infinity, repeatDelay: 0.2 }}
                />
              ))
            : null}

          <Fire first={first} caught={caught} still={Boolean(reduce)} />
        </div>

        <div className="space-y-1.5">
          <motion.h2
            className="text-title1 font-bold tracking-tight"
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: reduce ? 0 : CATCH_AT + 0.1, ease: EASE }}
          >
            {title}
          </motion.h2>
          <p className="flex items-baseline justify-center gap-2.5">
            <span className="relative inline-block overflow-hidden">
              <motion.span
                key={shown}
                className="num block bg-gradient-to-b from-[#ffe2a3] via-[#ff9a4d] to-[#ff5a2e] bg-clip-text text-[5.5rem] font-bold leading-[1.05] text-transparent"
                initial={reduce || !caught ? false : { y: 56, opacity: 0, scale: 0.8 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 360, damping: 18 }}
              >
                {shown}
              </motion.span>
            </span>
            <span className="text-headline font-semibold text-ink-2">day streak</span>
          </p>
          <motion.p
            className="mx-auto max-w-[260px] text-callout text-ink-2"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: reduce ? 0 : CATCH_AT + 0.5 }}
          >
            {line}
          </motion.p>
        </div>

        <p className="text-caption text-ink-3">Tap anywhere to close</p>
      </div>
    </motion.div>
  );
}

/** Each tongue of the flame sways to its own time, from its base, so the fire never repeats in step. */
const sway = (time: number, lean: number, lift: number) => ({
  animate: {
    scaleY: [1, 1 + lift, 1 - lift * 0.5, 1 + lift * 0.7, 1],
    scaleX: [1, 1 - lift * 0.5, 1 + lift * 0.4, 1 - lift * 0.3, 1],
    skewX: [0, lean, -lean * 0.8, lean * 0.5, 0],
  },
  transition: { duration: time, ease: "easeInOut" as const, repeat: Infinity },
});
const BASE = { transformBox: "fill-box" as const, transformOrigin: "50% 100%" };

/**
 * The flame itself. On day one it starts as a spark at the base and bursts into flame; on a
 * later day it is burning low, then surges as the day is added.
 */
function Fire({ first, caught, still }: { first: boolean; caught: boolean; still: boolean }) {
  const size = still ? 1 : caught ? 1 : first ? 0.08 : 0.62;
  return (
    <motion.svg
      width="200"
      height="200"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="relative overflow-visible"
      style={{ transformOrigin: "50% 92%", filter: "drop-shadow(0 0 26px rgb(255 122 46 / 0.55))" }}
      initial={still ? false : { scale: first ? 0.08 : 0.62, opacity: first ? 0.9 : 1 }}
      animate={{ scale: size, opacity: 1 }}
      transition={caught && !still ? { type: "spring", stiffness: 210, damping: 11, mass: 0.9 } : { duration: 0.3 }}
    >
      <defs>
        <linearGradient id="fire-outer" x1="12" y1="2" x2="12" y2="22.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffd98a" />
          <stop offset="0.45" stopColor="#ff9a4d" />
          <stop offset="1" stopColor="#ff4a24" />
        </linearGradient>
        <linearGradient id="fire-mid" x1="12" y1="6" x2="12" y2="22.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffe9b0" />
          <stop offset="0.6" stopColor="#ffb14d" />
          <stop offset="1" stopColor="#ff7a2e" />
        </linearGradient>
        <linearGradient id="fire-core" x1="12" y1="12" x2="12" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fffbea" />
          <stop offset="1" stopColor="#ffd98a" />
        </linearGradient>
      </defs>
      {/* A soft copy behind, for the haze around the flame. */}
      <motion.path d={OUTER} fill="#ff6a2e" opacity={0.35} style={{ ...BASE, filter: "blur(1.6px)" }} {...(still ? {} : sway(1.5, 3, 0.09))} />
      <motion.path d={OUTER} fill="url(#fire-outer)" style={BASE} {...(still ? {} : sway(1.15, 2.2, 0.06))} />
      <motion.g style={BASE} {...(still ? {} : sway(0.85, -3, 0.08))}>
        <path d={OUTER} fill="url(#fire-mid)" transform="translate(3.1 5.5) scale(0.74)" />
      </motion.g>
      <motion.path d={CORE} fill="url(#fire-core)" style={BASE} {...(still ? {} : sway(0.6, 4, 0.12))} />
    </motion.svg>
  );
}
