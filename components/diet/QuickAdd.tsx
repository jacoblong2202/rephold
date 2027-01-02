"use client";

import { PenLine, Plus, Search, Sparkles } from "@/components/ui/icons";
import { useState } from "react";
import { Button, Spinner } from "@/components/ui/Button";
import { describeFood, knownFood, recentFoods, SCAN_MESSAGE, type FoodEstimate, type KnownFood } from "@/lib/food";
import type { Row } from "@/lib/database.types";
import { haptic } from "@/lib/haptics";

/**
 * Logging without the camera: pick something eaten recently, search saved meals,
 * or type what the meal was and have it estimated.
 */
export function QuickAdd({
  logs,
  meals,
  onPick,
  onEstimate,
  onByHand,
}: {
  logs: Row<"protein_logs">[];
  meals: Row<"saved_meals">[];
  onPick: (food: KnownFood) => void;
  /** An estimate made from the typed description, to be checked before it is logged. */
  onEstimate: (estimate: FoodEstimate) => void;
  onByHand: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const query = text.trim().toLowerCase();
  const recent = recentFoods(logs, 40);
  const saved = meals.map((m) => knownFood(m)).filter((f): f is KnownFood => f !== null);
  const seen = new Set<string>();
  const known = [...recent, ...saved].filter((f) => (seen.has(f.key) ? false : (seen.add(f.key), true)));
  const shown = query ? known.filter((f) => f.name.toLowerCase().includes(query)).slice(0, 8) : recent.slice(0, 8);

  async function estimate() {
    if (query.length < 2 || busy) return;
    setBusy(true);
    setProblem(null);
    const result = await describeFood(text);
    setBusy(false);
    if (!result.ok) {
      haptic("warning");
      setProblem(
        result.code === "failed" || result.code === "bad_photo" || result.code === "declined"
          ? "That didn't come back. Try again, or add it by hand."
          : `${SCAN_MESSAGE[result.code].title}. You can still add it by hand.`,
      );
    } else if (!result.estimate.isFood) {
      haptic("warning");
      setProblem("That didn't read as food. Try naming what you ate, with amounts if you know them.");
    } else {
      onEstimate(result.estimate);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void estimate();
      }}
    >
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input
          className="field !pl-11"
          value={text}
          maxLength={300}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
          placeholder="2 eggs on toast, chicken wrap…"
          aria-label="Search your foods, or describe a meal"
          enterKeyHint="search"
          autoComplete="off"
        />
      </div>

      {shown.length > 0 ? (
        <div className="space-y-2">
          <p className="px-1 text-callout font-medium text-ink-2">{query ? "From your foods" : "Recent"}</p>
          <ul className="rounded-tile border border-line bg-fill p-1">
            {shown.map((food) => (
              <li key={food.key}>
                <button
                  type="button"
                  onClick={() => onPick(food)}
                  aria-label={`Log ${food.name}, ${
                    food.calories !== null ? `${food.calories} kilocalories` : `${food.protein} grams of protein`
                  }`}
                  className="pressable flex min-h-[56px] w-full items-center gap-3 rounded-[14px] px-3 text-left active:bg-fill-strong"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-semibold">{food.name}</span>
                    <span className="num block truncate text-caption text-ink-2">
                      {food.calories !== null
                        ? `P ${food.protein} · C ${food.carbs} · F ${food.fat} g`
                        : "Protein only"}
                    </span>
                  </span>
                  <span className="shrink-0">
                    <span className="num text-headline font-bold">{food.calories ?? food.protein}</span>{" "}
                    <span className="text-caption text-ink-2">{food.calories !== null ? "kcal" : "g"}</span>
                  </span>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-fill-strong">
                    <Plus className="size-[18px]" aria-hidden="true" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : !query ? (
        <p className="px-1 text-callout text-ink-2">
          Type what you ate and it&apos;s estimated for you. Foods you log will show up here to log again.
        </p>
      ) : null}

      {problem ? (
        <p className="px-1 text-callout text-ink-2" role="alert">
          {problem}
        </p>
      ) : null}

      <div className="space-y-2">
        {query.length >= 2 ? (
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
            {busy ? <Spinner /> : <Sparkles className="size-5" aria-hidden="true" />}
            <span className="truncate">{busy ? "Estimating" : `Estimate "${text.trim()}"`}</span>
          </Button>
        ) : null}
        <Button variant="ghost" className="w-full" onClick={onByHand}>
          <PenLine className="size-4" aria-hidden="true" />
          Enter the numbers by hand
        </Button>
      </div>
    </form>
  );
}
