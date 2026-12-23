"use client";

import { useState } from "react";
import { formatShort, fromISO } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import type { Unit } from "@/lib/units";
import { bodyWeightIn, type WeighIn } from "@/lib/weight";
import { WeightLine, weightScale } from "./WeightLine";

const withYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
/** "Wed 2 Sept" this year, "2 Sept 2025" for older weigh-ins. */
export const formatDay = (iso: string, today: string) =>
  iso.slice(0, 4) === today.slice(0, 4) ? formatShort(iso) : withYear.format(fromISO(iso));

/**
 * Weigh-ins over time. Touch or drag across it to read any point; it rests on the latest.
 */
export function TrendChart({
  points,
  before = null,
  goalKg,
  unit,
  today,
  from,
}: {
  points: WeighIn[];
  before?: WeighIn | null;
  goalKg: number | null;
  unit: Unit;
  today: string;
  from: string | null;
}) {
  const last = points.length - 1;
  const [picked, setPicked] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <p className="grid h-44 place-items-center text-center text-callout text-ink-3">No weigh-ins in this range.</p>
    );
  }

  const index = Math.min(picked ?? last, last);
  const point = points[index];
  const values = points.map((p) => bodyWeightIn(p.weight_kg, unit));
  const low = Math.min(...values);
  const high = Math.max(...values);
  const scale = weightScale({ points, before, goalKg, unit, from, today });

  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * 100;
    let nearest = 0;
    points.forEach((p, i) => {
      if (Math.abs(scale.x(p) - at) < Math.abs(scale.x(points[nearest]) - at)) nearest = i;
    });
    if (nearest !== index) haptic("selection");
    setPicked(nearest === last ? null : nearest);
  };

  return (
    <div className="pt-1">
      <p className="flex items-baseline justify-between gap-3" aria-live="polite">
        <span className="text-callout text-ink-2">{point.date === today ? "Today" : formatDay(point.date, today)}</span>
        <span>
          <span className="num text-title2 font-bold leading-none">{values[index].toFixed(1)}</span>{" "}
          <span className="text-caption text-ink-2">{unit}</span>
        </span>
      </p>

      <div
        className="relative mt-3 h-44 touch-pan-y"
        role="slider"
        tabIndex={0}
        aria-label="Body weight over time"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={index}
        aria-valuetext={`${formatDay(point.date, today)}: ${values[index].toFixed(1)} ${unit}`}
        onPointerDown={pick}
        onPointerMove={(e) => {
          if (e.buttons > 0 || e.pointerType === "touch") pick(e);
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          const next = Math.min(last, Math.max(0, index + (e.key === "ArrowLeft" ? -1 : 1)));
          setPicked(next === last ? null : next);
        }}
      >
        <span className="pointer-events-none absolute inset-x-0 bottom-0 border-t border-line" aria-hidden="true" />
        <span
          className="pointer-events-none absolute inset-y-0 border-l border-line-strong"
          style={{ left: `${scale.x(point)}%` }}
          aria-hidden="true"
        />
        <WeightLine points={points} before={before} scale={scale} picked={index} />
      </div>

      <div className="flex justify-between pt-2 text-caption text-ink-2" aria-hidden="true">
        <span>{formatDay(from ?? points[0].date, today)}</span>
        {high > low ? (
          <span className="num">
            {low.toFixed(1)} to {high.toFixed(1)} {unit}
          </span>
        ) : null}
        <span>Today</span>
      </div>
    </div>
  );
}
