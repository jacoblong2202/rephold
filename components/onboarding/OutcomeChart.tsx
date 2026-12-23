"use client";

import { motion, useReducedMotion } from "framer-motion";
import { formatDayMonth } from "@/lib/dates";
import { goalDateLabel, weightLabel } from "@/lib/onboarding";
import type { Unit } from "@/lib/units";
import { EASE } from "./parts";

const W = 318;
const H = 132;
const X0 = 8;
const X1 = W - 8;
const HIGH = 14;
const LOW = H - 26;

/** Today's weight to the goal weight as one line, drawn in once. */
export function OutcomeChart({
  startKg,
  goalKg,
  goalDate,
  today,
  unit,
}: {
  startKg: number;
  goalKg: number;
  goalDate: string;
  today: string;
  unit: Unit;
}) {
  const reduced = useReducedMotion();
  const losing = goalKg < startKg;
  const y0 = losing ? HIGH : LOW;
  const y1 = losing ? LOW : HIGH;
  const mid = (X1 - X0) / 2;
  const line = `M ${X0} ${y0} C ${X0 + mid * 0.9} ${y0}, ${X1 - mid * 0.9} ${y1}, ${X1} ${y1}`;
  const area = `${line} L ${X1} ${H} L ${X0} ${H} Z`;

  const start = (
    <p className="text-left">
      <span className="num block text-headline font-bold leading-tight">{weightLabel(startKg, unit)}</span>
      <span className="block text-caption text-ink-3">Today</span>
    </p>
  );
  const end = (
    <p className="text-right">
      <span className="num block text-headline font-bold leading-tight text-accent">{weightLabel(goalKg, unit)}</span>
      <span className="block text-caption text-ink-2">{formatDayMonth(goalDate)}</span>
    </p>
  );

  return (
    <div
      role="img"
      aria-label={`From ${weightLabel(startKg, unit)} today to ${weightLabel(goalKg, unit)} by ${goalDateLabel(goalDate, today)}`}
    >
      <div className="flex min-h-10 items-end justify-between" aria-hidden="true">
        {losing ? start : <span />}
        {losing ? <span /> : end}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-hidden="true">
        <defs>
          <linearGradient id="outcome-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--color-accent)" stopOpacity="0.2" />
            <stop offset="1" stopColor="var(--color-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={X0} x2={X1} y1={y1} y2={y1} stroke="rgb(255 255 255 / 0.22)" strokeWidth="1" strokeDasharray="3 5" />
        <motion.path
          d={area}
          fill="url(#outcome-fill)"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.5, ease: EASE }}
        />
        <motion.path
          d={line}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="3"
          strokeLinecap="round"
          initial={reduced ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.9, delay: 0.15, ease: EASE }}
        />
        <circle cx={X0} cy={y0} r="5" fill="var(--color-base)" stroke="rgb(255 255 255 / 0.6)" strokeWidth="2" />
        <motion.circle
          cx={X1}
          cy={y1}
          r="6"
          fill="var(--color-accent)"
          stroke="var(--color-base)"
          strokeWidth="2"
          initial={reduced ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.95, ease: EASE }}
          style={{ transformOrigin: `${X1}px ${y1}px` }}
        />
      </svg>
      <div className="-mt-5 flex min-h-10 items-start justify-between" aria-hidden="true">
        {losing ? <span /> : start}
        {losing ? end : <span />}
      </div>
    </div>
  );
}
