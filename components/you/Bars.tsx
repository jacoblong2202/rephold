"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { haptic } from "@/lib/haptics";

export type Bar = { label: string; name: string; value: number };

/**
 * A row of bars you can run a finger along. The line above always says, in words,
 * which bar is picked and what it stands for, so nothing depends on reading heights.
 */
export function Bars({
  title,
  bars,
  describe,
  reference,
  color = "bg-accent",
  dim = "bg-accent/40",
}: {
  /** What the chart is, for screen readers. */
  title: string;
  bars: Bar[];
  /** One bar in words: "4 workouts". */
  describe: (bar: Bar) => string;
  /** A goal drawn as a dashed line. */
  reference?: number | null;
  /** The picked bar's colour, and the quieter one the rest wear. */
  color?: string;
  dim?: string;
}) {
  const last = bars.length - 1;
  // It opens on the latest bar with something in it.
  const [picked, setPicked] = useState(() => {
    const latest = bars.findLastIndex((b) => b.value > 0);
    return latest === -1 ? last : latest;
  });
  const bar = bars[picked];
  const max = Math.max(...bars.map((b) => b.value), reference ?? 0, 1);
  // Thirty-one day numbers won't fit, so a month of days labels one a week,
  // and drops a label that would sit against the picked day's.
  const labelled = (i: number) => bars.length <= 13 || (i % 7 === 0 && Math.abs(i - picked) !== 1);

  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.min(last, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * bars.length)));
    if (i !== picked) {
      haptic("selection");
      setPicked(i);
    }
  };

  return (
    <div>
      <p className="flex items-baseline justify-between gap-3 text-callout" aria-live="polite">
        <span className="truncate text-ink-2">{bar.name}</span>
        <span className="num shrink-0 font-semibold">{describe(bar)}</span>
      </p>
      <div
        className={cn("relative mt-2 flex h-24 touch-pan-y items-end", bars.length > 13 ? "gap-[3px]" : "gap-1.5")}
        role="slider"
        tabIndex={0}
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={picked}
        aria-valuetext={`${bar.name}: ${describe(bar)}`}
        onPointerDown={pick}
        onPointerMove={(e) => {
          if (e.buttons > 0 || e.pointerType === "touch") pick(e);
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          setPicked(Math.min(last, Math.max(0, picked + (e.key === "ArrowLeft" ? -1 : 1))));
        }}
      >
        {reference ? (
          <span
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ink-3"
            style={{ bottom: `${(reference / max) * 100}%` }}
            aria-hidden="true"
          />
        ) : null}
        {bars.map((b, i) => (
          <span key={i} className="flex h-full flex-1 items-end" aria-hidden="true">
            <span
              className={cn(
                "grow-up block w-full transition-[height,background-color] duration-300 ease-out-quint",
                b.value === 0 ? "rounded-[2px]" : "rounded-t-[4px]",
                i === picked ? color : b.value === 0 ? "bg-white/10" : dim,
              )}
              style={{
                height: b.value === 0 ? 2 : `${Math.max((b.value / max) * 100, 5)}%`,
                // The whole row is up in a third of a second, however many bars there are.
                animationDelay: `${Math.round((i / bars.length) * 320)}ms`,
              }}
            />
          </span>
        ))}
      </div>
      <div className={cn("flex pt-1.5", bars.length > 13 ? "gap-[3px]" : "gap-1.5")} aria-hidden="true">
        {bars.map((b, i) => (
          <span
            key={i}
            className={cn(
              "num flex-1 overflow-visible whitespace-nowrap text-center text-caption",
              i === picked ? "font-semibold text-ink" : "text-ink-3",
            )}
          >
            {labelled(i) || i === picked ? b.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
