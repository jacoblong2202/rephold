"use client";

import { Plus } from "@/components/ui/icons";
import Link from "next/link";
import { useState } from "react";
import { RollingNumber } from "@/components/ui/motion";
import { inHue } from "@/lib/habitLook";
import { useStore } from "@/lib/store";
import { bodyWeightIn, comparison, formatBodyWeight } from "@/lib/weight";
import { WeightLogSheet } from "./WeightLogSheet";

/** Body weight, last on Today: the latest weigh-in, how it has moved, and one tap to log. The card opens its history and goal. */
export function TodayWeight() {
  const { data, today, unit } = useStore();
  const [logging, setLogging] = useState(false);
  if (!data || !today) return null;

  const weights = data.bodyWeights;
  const latest = weights[weights.length - 1];
  const goalKg = data.profile.goal_weight_kg === null ? null : Number(data.profile.goal_weight_kg);

  // Against a month ago when there is one, else against the first weigh-in.
  const against = comparison(weights);
  const moved = latest && against ? bodyWeightIn(latest.weight_kg, unit) - bodyWeightIn(against.from.weight_kg, unit) : 0;
  const change =
    against && Math.abs(moved) >= 0.05
      ? `${Math.abs(moved).toFixed(1)} ${moved < 0 ? "down" : "up"} ${against.monthAgo ? "in a month" : "since you began"}`
      : null;

  // The last few weigh-ins as a line: where it started, hollow, and where it is now, filled.
  const recent = weights.slice(-12).map((w) => bodyWeightIn(w.weight_kg, unit));
  const low = Math.min(...recent);
  const span = Math.max(Math.max(...recent) - low, 0.4);
  const points = recent.map((v, i) => ({
    x: 5 + (i / Math.max(recent.length - 1, 1)) * 130,
    y: 39 - ((v - low) / span) * 34,
  }));
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <>
      <section
        className="pane relative flex min-w-0 flex-col !px-3.5 transition-transform duration-300 ease-out-quint has-[>a:active]:scale-[0.985]"
        style={inHue("signal")}
      >
        <Link
          href="/weight?from=today"
          aria-label={`Body weight${latest ? `, ${formatBodyWeight(latest.weight_kg, unit)}` : ""}${
            change ? `, ${change}` : ""
          }${goalKg !== null ? `, goal ${formatBodyWeight(goalKg, unit)}` : ""}: history and goal`}
          className="absolute inset-0 rounded-[24px]"
        />
        <div className="relative flex items-start justify-between gap-2">
          <p className="eyebrow pointer-events-none !tracking-[0.06em]">Weight</p>
          <button
            type="button"
            onClick={() => setLogging(true)}
            aria-label="Log weight"
            className="round pressable -mr-0.5 -mt-1 grid size-11 shrink-0 place-items-center rounded-full"
          >
            <Plus className="size-5" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
        <div className="pointer-events-none relative flex min-h-12 flex-1 items-center py-2">
          {points.length > 1 ? (
            <svg viewBox="0 0 140 44" className="fade-in h-11 w-full overflow-visible" aria-hidden="true">
              <polyline
                points={points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
                fill="none"
                stroke="var(--color-accent)"
                strokeOpacity="0.55"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              <circle cx={first.x} cy={first.y} r="3.5" fill="var(--color-base)" stroke="rgb(245 245 242 / 0.75)" strokeWidth="2" />
              <circle cx={last.x} cy={last.y} r="5" fill="var(--color-accent)" />
            </svg>
          ) : null}
        </div>
        <div className="pointer-events-none relative">
          {latest ? (
            <>
              <p className="truncate">
                <span className="num text-[2.25rem] leading-10">
                  <RollingNumber value={bodyWeightIn(latest.weight_kg, unit)} decimals={1} />
                </span>
                <span className="text-caption text-ink-2"> {unit}</span>
              </p>
              <p className="truncate text-xs leading-4 text-[#ffb59c]">{change ?? "\u00a0"}</p>
            </>
          ) : (
            <>
              <p className="text-[1.375rem] font-bold leading-7 tracking-[-0.02em]">Log it</p>
              <p className="text-xs leading-4 text-ink-2">No weigh-ins yet</p>
            </>
          )}
        </div>
      </section>
      {/* Outside the card, so the sheet covers the whole screen. */}
      <WeightLogSheet open={logging} onClose={() => setLogging(false)} />
    </>
  );
}
