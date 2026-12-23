"use client";

import { animate, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Stepper } from "@/components/ui/controls";
import { cn } from "@/lib/cn";
import type { FoodEstimate } from "@/lib/food";
import type { FoodEntry } from "@/lib/store";
import { MacroDot } from "./MacroGoals";

const LIMIT = { calories: 5000, protein: 500, carbs: 1000, fat: 500 } as const;
type Macro = keyof typeof LIMIT;

/** The order the numbers count in when an estimate arrives, and how far apart they start. */
const ORDER: Macro[] = ["calories", "protein", "carbs", "fat"];
const STAGGER = 0.11;
const RUN = 1 - STAGGER * (ORDER.length - 1);
const COUNT_IN_SECONDS = 1.15;
/** Each number's own share of the count, easing out as it reaches its value. */
const countShare = (progress: number, key: Macro) => {
  const p = Math.min(1, Math.max(0, (progress - ORDER.indexOf(key) * STAGGER) / RUN));
  return 1 - (1 - p) ** 4;
};
/** Calories each gram carries, for the bar that splits the meal three ways. */
const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;
const SPLIT = [
  { key: "protein", tone: "bg-protein" },
  { key: "carbs", tone: "bg-carbs" },
  { key: "fat", tone: "bg-fat" },
] as const;

/** A whole number from a text field, or null when it isn't one. */
const read = (text: string, max: number) => {
  if (text.trim() === "") return null;
  const n = Number(text.replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : null;
};

/**
 * One meal, ready to log. After a scan it arrives filled in and every number can be
 * corrected; opened empty it's the way to add a meal by hand.
 */
export function FoodForm({
  thumb,
  estimate,
  source = "your photo",
  initial,
  rescanning = false,
  onRescan,
  submitLabel = "Log meal",
  onLog,
}: {
  thumb: string | null;
  estimate: FoodEstimate | null;
  /** What the estimate was made from, as it reads in a sentence. */
  source?: string;
  /** Numbers to start from when they came from somewhere other than a photo estimate. */
  initial?: FoodEntry;
  rescanning?: boolean;
  /** Run the photo again with a detail added. Only offered after a scan. */
  onRescan?: (hint: string) => void;
  /** What the button says, for when the form saves a meal instead of logging one. */
  submitLabel?: string;
  onLog: (food: FoodEntry) => void;
}) {
  const start = initial ?? (estimate?.isFood ? estimate : null);
  const [name, setName] = useState(start?.name ?? "");
  const [text, setText] = useState<Record<Macro, string>>({
    calories: start ? String(start.calories) : "",
    protein: start ? String(start.protein) : "",
    carbs: start ? String(start.carbs) : "",
    fat: start ? String(start.fat) : "",
  });
  const [servings, setServings] = useState(1);
  const [hint, setHint] = useState("");
  const [tried, setTried] = useState(false);

  // A fresh estimate arrives: its numbers count up from nothing, once. Touching any of them ends it.
  const reduced = useReducedMotion();
  const arrives = Boolean(estimate?.isFood) && !initial;
  const [counted, setCounted] = useState(arrives ? 0 : 1);
  const counting = arrives && !reduced && counted < 1;
  useEffect(() => {
    if (!arrives || reduced) return;
    const run = animate(0, 1, { duration: COUNT_IN_SECONDS, delay: 0.16, ease: "linear", onUpdate: setCounted });
    return () => run.stop();
  }, [arrives, reduced]);

  const values = {
    calories: read(text.calories, LIMIT.calories),
    protein: read(text.protein, LIMIT.protein),
    carbs: read(text.carbs, LIMIT.carbs),
    fat: read(text.fat, LIMIT.fat),
  };
  const total = (key: Macro) => Math.min(LIMIT[key], Math.round((values[key] ?? 0) * servings));
  const complete = Object.values(values).every((v) => v !== null);
  const splitTotal = SPLIT.reduce((sum, { key }) => sum + (values[key] ?? 0) * KCAL_PER_G[key], 0);
  const valid = complete && name.trim().length > 0 && total("calories") + total("protein") > 0;

  const field = (key: Macro, label: string, unit: string, big = false) => (
    <label
      className={cn(
        "block space-y-1 rounded-tile border bg-fill p-3 focus-within:border-accent",
        tried && values[key] === null ? "border-danger" : "border-line",
      )}
    >
      <span className="flex items-center gap-1.5 text-caption font-medium text-ink-2">
        {key !== "calories" ? <MacroDot macro={key} /> : null}
        {label}
      </span>
      {/* Inputs inherit their font, so the numeral style sits on this wrapper. */}
      <span className={cn("num flex items-baseline gap-1 font-bold", big ? "text-title1" : "text-title2")}>
        <input
          className="w-full min-w-0 bg-transparent p-0 placeholder:text-ink-3 focus:outline-none"
          inputMode="numeric"
          placeholder="0"
          value={counting ? String(Math.round((values[key] ?? 0) * countShare(counted, key))) : text[key]}
          aria-label={`${label} in ${unit === "kcal" ? "kilocalories" : "grams"}`}
          aria-invalid={tried && values[key] === null}
          onFocus={(e) => {
            setCounted(1);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            setCounted(1);
            setText((t) => ({ ...t, [key]: e.target.value }));
          }}
        />
        <span className="shrink-0 font-sans text-callout font-medium tracking-normal text-ink-2" aria-hidden="true">
          {unit}
        </span>
      </span>
    </label>
  );

  return (
    <form
      // A finished scan lays itself out from the top; a blank form is simply there.
      className={cn("space-y-4", estimate?.isFood && "enter")}
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!valid) return;
        onLog({
          name: name.trim().slice(0, 60),
          calories: total("calories"),
          protein: total("protein"),
          carbs: total("carbs"),
          fat: total("fat"),
          thumb,
        });
      }}
    >
      {estimate && !estimate.isFood ? (
        <p className="rounded-tile border border-line bg-fill px-4 py-3 text-callout text-ink-2">
          <span className="block font-semibold text-ink">No food spotted in {source}</span>
          {estimate.note || "You can fill the meal in below, or close this and try again."}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- a tiny data URL made on the device
          <img src={thumb} alt="" className={cn("size-16 shrink-0 rounded-tile object-cover", arrives && "pop-in")} />
        ) : null}
        <div className="min-w-0 flex-1">
          <input
            className={cn("field", tried && name.trim() === "" && "!border-danger")}
            maxLength={60}
            placeholder="Chicken and rice"
            aria-label="Meal name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            enterKeyHint="done"
          />
          {estimate?.isFood && estimate.portion ? (
            <p className="truncate px-1 pt-1.5 text-caption text-ink-2">{estimate.portion}</p>
          ) : null}
        </div>
      </div>

      {field("calories", "Calories", "kcal", true)}
      {arrives && splitTotal > 0 ? (
        // Where the calories come from, drawn in as the numbers count. The dots on the three boxes below are its key.
        <div
          className="-mt-2 flex h-1.5 gap-[3px] overflow-hidden rounded-full"
          style={counting ? { clipPath: `inset(0 ${(1 - countShare(counted, "calories")) * 100}% 0 0 round 999px)` } : undefined}
          aria-hidden="true"
        >
          {SPLIT.map(({ key, tone }) => (
            <span
              key={key}
              className={cn("h-full rounded-full transition-[flex-grow] duration-500 ease-out-quint", tone)}
              style={{ flexGrow: (values[key] ?? 0) * KCAL_PER_G[key], flexBasis: 0 }}
            />
          ))}
        </div>
      ) : null}
      <div className="-mt-2 grid grid-cols-3 gap-2">
        {field("protein", "Protein", "g")}
        {field("carbs", "Carbs", "g")}
        {field("fat", "Fat", "g")}
      </div>
      {tried && !valid ? (
        <p role="alert" className="px-1 text-callout text-danger">
          {name.trim() === "" ? "Give the meal a name." : "Fill in each number. Use 0 where there's none."}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-3 px-1">
        <div className="min-w-0">
          <p className="text-body font-semibold">Servings</p>
          {servings !== 1 && complete ? (
            <p className="num truncate text-caption text-ink-2">
              Logs {total("calories")} kcal · {total("protein")} g protein
            </p>
          ) : null}
        </div>
        <Stepper label="servings" value={servings} onChange={setServings} min={0.5} max={10} step={0.5} />
      </div>

      {estimate?.isFood && estimate.items.length > 1 ? (
        <div className="rounded-tile border border-line bg-fill px-4 py-1">
          <ul className="divide-y divide-line">
            {estimate.items.map((item, i) => (
              <motion.li
                key={i}
                className="flex items-baseline gap-3 py-2.5"
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, delay: 0.3 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-callout font-medium">{item.name}</span>
                  <span className="block truncate text-caption text-ink-2">{item.portion}</span>
                </span>
                <span className="num shrink-0 text-callout font-semibold text-ink-2">{item.calories} kcal</span>
              </motion.li>
            ))}
          </ul>
        </div>
      ) : null}

      {estimate?.isFood ? (
        <p className="px-1 text-caption text-ink-2">
          {estimate.confidence === "high" ? `Estimated from ${source}.` : `A rough estimate from ${source}.`}{" "}
          {estimate.note} Change any number that looks off.
        </p>
      ) : null}

      {onRescan ? (
        <div className="flex items-center gap-2">
          <input
            className="field min-w-0 flex-1"
            maxLength={200}
            placeholder="e.g. fried in butter"
            aria-label="A detail to improve the estimate"
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            enterKeyHint="go"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (hint.trim() && !rescanning) onRescan(hint);
              }
            }}
          />
          <Button
            size="sm"
            className="shrink-0"
            disabled={hint.trim() === ""}
            loading={rescanning}
            onClick={() => onRescan(hint)}
          >
            Re-estimate
          </Button>
        </div>
      ) : null}

      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={rescanning}>
        {submitLabel}
      </Button>
    </form>
  );
}
