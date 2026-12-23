import { useId } from "react";
import { cn } from "@/lib/cn";
import { smoothPath } from "@/lib/curve";
import { fromISO } from "@/lib/dates";
import type { Unit } from "@/lib/units";
import { bodyWeightIn, type WeighIn } from "@/lib/weight";

const dayNumber = (iso: string) => Math.round(fromISO(iso).getTime() / 86_400_000);

/** Where each weigh-in sits on the chart, as percentages of its box. */
export function weightScale({
  points,
  before,
  goalKg,
  unit,
  from,
  today,
}: {
  points: WeighIn[];
  /** The weigh-in before the range, which the line comes in from. */
  before?: WeighIn | null;
  goalKg: number | null;
  unit: Unit;
  /** First day of the range, or null to start at the first weigh-in. */
  from: string | null;
  today: string;
}) {
  const shown = (w: WeighIn) => bodyWeightIn(w.weight_kg, unit);
  const values = [...(before ? [before] : []), ...points].map(shown);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const goal = goalKg === null ? null : bodyWeightIn(goalKg, unit);
  // A goal close to the line is drawn with it; a distant one would flatten the trend.
  const reach = unit === "kg" ? 5 : 11;
  const goalNear = goal !== null && goal >= low - reach && goal <= high + reach;
  const bottom = goalNear ? Math.min(low, goal) : low;
  const top = goalNear ? Math.max(high, goal) : high;
  // Some headroom so a flat week doesn't look like a cliff.
  const pad = Math.max((top - bottom) * 0.15, 0.5);
  const startDay = dayNumber(from ?? points[0].date);
  const span = Math.max(dayNumber(today) - startDay, 1);
  const y = (value: number) => (1 - (value - (bottom - pad)) / (top - bottom + pad * 2)) * 100;
  return {
    x: (w: WeighIn) => (points.length === 1 && !from ? 50 : ((dayNumber(w.date) - startDay) / span) * 100),
    y: (w: WeighIn) => y(shown(w)),
    goalY: goalNear ? y(goal) : null,
  };
}

/** Body weight as one smooth line over a soft fill, with the goal dashed across it when it's close. */
export function WeightLine({
  points,
  before = null,
  scale,
  picked,
  bare = false,
}: {
  points: WeighIn[];
  before?: WeighIn | null;
  scale: ReturnType<typeof weightScale>;
  /** The weigh-in wearing the big dot. */
  picked: number;
  /** Only the line and its last dot, for a small card. */
  bare?: boolean;
}) {
  const id = useId();
  const { x, y, goalY } = scale;
  const line = [...(before ? [before] : []), ...points].map((w): [number, number] => [x(w), y(w)]);
  const path = smoothPath(line);
  const dots = !bare && points.length <= 14;
  return (
    <>
      {goalY !== null && !bare ? (
        <span
          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ink-3"
          style={{ top: `${goalY}%` }}
          aria-hidden="true"
        >
          <span className="absolute left-0 -translate-y-full pb-0.5 text-[0.6875rem] font-semibold text-ink-2">
            Goal
          </span>
        </span>
      ) : null}
      {line.length > 1 ? (
        <svg
          className="draw-in pointer-events-none absolute inset-0 size-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--color-accent)" stopOpacity="0.28" />
              <stop offset="1" stopColor="var(--color-accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {bare ? null : (
            <path
              d={`${path}L${line[line.length - 1][0].toFixed(2)},100L${line[0][0].toFixed(2)},100Z`}
              fill={`url(#${id})`}
            />
          )}
          <path
            d={path}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth={bare ? 3 : 2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      ) : null}
      {points.map((p, i) =>
        dots || i === picked ? (
          <span
            key={p.id}
            className={cn(
              "fade-in pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-[#15191f] transition-[width,height] duration-200",
              i === picked ? "size-3.5" : "size-2",
            )}
            style={{ left: `${x(p)}%`, top: `${y(p)}%`, animationDelay: `${Math.round(Math.max(x(p), 0) * 4.5)}ms` }}
            aria-hidden="true"
          />
        ) : null,
      )}
    </>
  );
}
