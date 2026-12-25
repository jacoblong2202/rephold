"use client";

import { Plus } from "lucide-react";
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

  return (
    <>
      <section
        className="pane relative flex items-center gap-3 !py-3 transition-transform duration-300 ease-out-quint has-[>a:active]:scale-[0.985]"
        style={inHue("signal")}
      >
        <Link
          href="/weight?from=today"
          aria-label={`Body weight${latest ? `, ${formatBodyWeight(latest.weight_kg, unit)}` : ""}${
            change ? `, ${change}` : ""
          }${goalKg !== null ? `, goal ${formatBodyWeight(goalKg, unit)}` : ""}: history and goal`}
          className="absolute inset-0 rounded-[24px]"
        />
        <div className="pointer-events-none relative min-w-0 flex-1">
          <p className="eyebrow">Weight</p>
          {latest ? (
            <p className="truncate">
              <span className="num text-[1.75rem] leading-7">
                <RollingNumber value={bodyWeightIn(latest.weight_kg, unit)} decimals={1} />
              </span>
              <span className="text-caption text-ink-2"> {unit}</span>
              {change ? <span className="pl-2 text-caption text-[#ffb59c]">{change}</span> : null}
            </p>
          ) : (
            <p className="truncate text-[1.375rem] font-bold leading-7 tracking-[-0.02em]">Log it</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setLogging(true)}
          aria-label="Log weight"
          className="round pressable relative grid size-11 shrink-0 place-items-center rounded-full"
        >
          <Plus className="size-5" strokeWidth={1.8} aria-hidden="true" />
        </button>
      </section>
      {/* Outside the card, so the sheet covers the whole screen. */}
      <WeightLogSheet open={logging} onClose={() => setLogging(false)} />
    </>
  );
}
