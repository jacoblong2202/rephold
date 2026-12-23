"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { haptic } from "@/lib/haptics";

const SPARKS = Array.from({ length: 14 }, (_, i) => (i / 14) * Math.PI * 2);
const SIZE = 196;
const STROKE = 14;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

/** The moment a day starts to count: the ring closes, the tick draws, the streak steps up. */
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
  // Start on yesterday's number, then step up to today's.
  const [shown, setShown] = useState(reduce ? streak : Math.max(streak - 1, 0));

  useEffect(() => {
    haptic("success");
  }, []);

  useEffect(() => {
    const step = setTimeout(() => setShown(streak), 950);
    const close = setTimeout(onClose, 3400);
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

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${full ? "Day complete" : "Today counts"}. ${streak} day streak.`}
      className="fixed inset-0 z-[70] grid place-items-center bg-base/80 backdrop-blur-xl"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      onClick={onClose}
    >
      <div className="flex flex-col items-center gap-7 px-8 text-center">
        <div className="relative" style={{ width: SIZE, height: SIZE }}>
          {!reduce
            ? SPARKS.map((angle, i) => (
                <motion.span
                  key={i}
                  className="absolute left-1/2 top-1/2 size-2 rounded-full bg-accent"
                  initial={{ x: -4, y: -4, opacity: 0, scale: 0.4 }}
                  animate={{
                    x: Math.cos(angle) * 138 - 4,
                    y: Math.sin(angle) * 138 - 4,
                    opacity: [0, 1, 0],
                    scale: [0.4, 1, 0.5],
                  }}
                  transition={{ duration: 0.9, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
                />
              ))
            : null}
          <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="-rotate-90">
            <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth={STROKE} />
            <motion.circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={C}
              initial={{ strokeDashoffset: reduce ? 0 : C * 0.3 }}
              animate={{ strokeDashoffset: 0 }}
              transition={{ duration: reduce ? 0 : 0.6, ease: [0.22, 1, 0.36, 1] }}
            />
          </svg>
          <svg viewBox="0 0 24 24" fill="none" className="absolute inset-0 m-auto size-24">
            <motion.path
              d="M5.5 12.5l4.2 4.2L18.5 7.8"
              stroke="var(--color-accent)"
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: reduce ? 1 : 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: reduce ? 0 : 0.35, delay: reduce ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
            />
          </svg>
        </div>

        <div className="space-y-2">
          <h2 className="text-title1 font-bold tracking-tight">{full ? "Day complete" : "Today counts"}</h2>
          <p className="flex items-baseline justify-center gap-2">
            <motion.span
              key={shown}
              className="num text-display font-bold text-accent"
              initial={reduce ? false : { y: 14, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 26 }}
            >
              {shown}
            </motion.span>
            <span className="text-headline font-semibold text-ink-2">day streak</span>
          </p>
        </div>

        <p className="text-callout text-ink-3">Tap anywhere to close</p>
      </div>
    </motion.div>
  );
}
