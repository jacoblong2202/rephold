"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { cn } from "@/lib/cn";

/** Visual tick. The surrounding row or button owns the tap and the semantics. */
export function TickBox({ checked, size = 32, className }: { checked: boolean; size?: number; className?: string }) {
  const reduce = useReducedMotion();
  // Counts the times it has been ticked while on screen, so the ring answers a tap and not a page load.
  const [was, setWas] = useState(checked);
  const [ticks, setTicks] = useState(0);
  if (was !== checked) {
    setWas(checked);
    if (checked) setTicks((n) => n + 1);
  }
  return (
    <motion.span
      aria-hidden="true"
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full border-2 transition-colors duration-200",
        checked ? "border-accent bg-accent" : "border-line-strong bg-transparent",
        className,
      )}
      style={{ width: size, height: size }}
      initial={false}
      animate={reduce ? undefined : { scale: checked ? [0.86, 1.08, 1] : 1 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
      {ticks > 0 && checked && !reduce ? (
        <motion.span
          key={ticks}
          className="absolute -inset-0.5 rounded-full border-2 border-accent"
          initial={{ scale: 1, opacity: 0.7 }}
          animate={{ scale: 1.55, opacity: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        />
      ) : null}
      {ticks > 0 && checked && !reduce ? <span key={`sparks${ticks}`} className="burst absolute inset-0" /> : null}
      <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} fill="none">
        <motion.path
          d="M5.5 12.5l4.2 4.2L18.5 7.8"
          stroke="var(--color-on-accent)"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ duration: reduce ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
    </motion.span>
  );
}
