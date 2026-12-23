"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { SmallCard } from "@/components/today/cards";
import { RollingNumber } from "@/components/ui/motion";
import { useStore } from "@/lib/store";
import { bodyWeightIn, formatBodyWeight } from "@/lib/weight";
import { WeightLogSheet } from "./WeightLogSheet";

/** Body weight on Today, beside the workout: the latest weigh-in, and one tap to log. The card opens its history and goal. */
export function TodayWeight() {
  const { data, today, unit } = useStore();
  const [logging, setLogging] = useState(false);
  if (!data || !today) return null;

  const weights = data.bodyWeights;
  const latest = weights[weights.length - 1];
  const goalKg = data.profile.goal_weight_kg === null ? null : Number(data.profile.goal_weight_kg);

  return (
    <>
      <SmallCard
        href="/weight?from=today"
        hue="weight"
        label="Weight"
        aria={`Body weight${latest ? `, ${formatBodyWeight(latest.weight_kg, unit)}` : ""}${
          goalKg !== null ? `, goal ${formatBodyWeight(goalKg, unit)}` : ""
        }: history and goal`}
        value={
          latest ? (
            <span className="num text-[1.5625rem]">
              <RollingNumber value={bodyWeightIn(latest.weight_kg, unit)} decimals={1} />
              <span className="text-callout text-ink-2"> {unit}</span>
            </span>
          ) : (
            "Log it"
          )
        }
      >
        <button
          type="button"
          onClick={() => setLogging(true)}
          aria-label="Log weight"
          className="round pressable pointer-events-auto grid size-11 place-items-center rounded-full"
        >
          <Plus className="size-[19px]" strokeWidth={1.9} aria-hidden="true" />
        </button>
      </SmallCard>
      {/* Outside the card, so the sheet covers the whole screen. */}
      <WeightLogSheet open={logging} onClose={() => setLogging(false)} />
    </>
  );
}
