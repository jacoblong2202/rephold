"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useEffect, type ReactNode } from "react";

export const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * A number that glides to its new value when it changes. It never counts up from zero
 * on a page load: the movement means something was logged. Still when motion is reduced.
 */
export function RollingNumber({
  value,
  decimals = 0,
  className,
}: {
  value: number;
  decimals?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const format = (n: number) =>
    n.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const current = useMotionValue(value);
  const text = useTransform(current, format);

  useEffect(() => {
    if (reduced) {
      current.set(value);
      return;
    }
    const controls = animate(current, value, { duration: 0.6, ease: EASE });
    return () => controls.stop();
  }, [value, reduced, current]);

  return (
    <span className={className}>
      <span className="sr-only">{format(value)}</span>
      <motion.span aria-hidden="true">{text}</motion.span>
    </span>
  );
}

const SHUT = { height: 0, opacity: 0, overflow: "hidden" } as const;
const OPEN = { height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } } as const;
const ROOM = { height: { duration: 0.28, ease: EASE }, opacity: { duration: 0.2, ease: EASE } };

/** A list row that makes room for itself, and closes the gap when it goes. Use inside AnimatePresence. */
export function GrowRow({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <motion.li className={className} initial={SHUT} animate={OPEN} exit={SHUT} transition={ROOM}>
      {children}
    </motion.li>
  );
}

/** The same for a block that opens in place, such as the detail under a row. Use inside AnimatePresence. */
export function Unfold({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <motion.div className={className} initial={SHUT} animate={OPEN} exit={SHUT} transition={ROOM}>
      {children}
    </motion.div>
  );
}
