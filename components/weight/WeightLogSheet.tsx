"use client";

import { Minus, Plus } from "@/components/ui/icons";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import { addDays, formatShort } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import { useStore } from "@/lib/store";
import { bodyWeightNumber, bodyWeightToKg, formatBodyWeight, WEIGHT_LIMITS } from "@/lib/weight";

/** Log a weigh-in: today by default, or any earlier day. */
export function WeightLogSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Log weight">
      {open ? <LogForm onDone={onClose} /> : null}
    </Sheet>
  );
}

function LogForm({ onDone }: { onDone: () => void }) {
  const { data, today, unit, logWeight, toast } = useStore();
  const weights = data?.bodyWeights ?? [];
  const latest = weights[weights.length - 1];
  const [text, setText] = useState(latest ? bodyWeightNumber(latest.weight_kg, unit) : "");
  const [date, setDate] = useState(today ?? "");
  const [otherDay, setOtherDay] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!today) return null;
  const yesterday = addDays(today, -1);
  const limits = WEIGHT_LIMITS[unit];
  const value = Number(text.replace(",", "."));
  const existing = weights.find((w) => w.date === date);

  const nudge = (direction: 1 | -1) => {
    const base = Number.isFinite(value) && text.trim() !== "" ? value : limits.min;
    haptic("selection");
    setError(null);
    setText((Math.round((base + direction * 0.1) * 10) / 10).toFixed(1));
  };

  async function save() {
    if (text.trim() === "" || !Number.isFinite(value) || value < limits.min || value > limits.max) {
      haptic("warning");
      setError(`Enter a weight between ${limits.min} and ${limits.max} ${unit}.`);
      return;
    }
    if (!date || date > today!) {
      haptic("warning");
      setError("Pick today or an earlier day.");
      return;
    }
    setSaving(true);
    const ok = await logWeight(date, bodyWeightToKg(value, unit));
    setSaving(false);
    if (!ok) return;
    toast({ title: `Logged ${value.toFixed(1)} ${unit}${date === today ? "" : ` for ${formatShort(date)}`}` });
    onDone();
  }

  const chip = (active: boolean) =>
    cn(
      "pressable inline-flex min-h-11 items-center rounded-full border px-4 text-callout font-semibold",
      active ? "border-accent bg-accent-dim text-ink" : "border-line bg-fill text-ink-2",
    );
  const step = "pressable grid size-12 shrink-0 place-items-center rounded-full border border-line bg-fill-strong text-ink";

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <button type="button" className={step} onClick={() => nudge(-1)} aria-label={`0.1 ${unit} lighter`}>
          <Minus className="size-5" aria-hidden="true" />
        </button>
        {/* Inputs inherit their font, so the size is set here on the label. */}
        <label className="num flex min-w-0 flex-1 items-baseline justify-center gap-2 text-title1 font-bold">
          <span className="sr-only">Weight in {unit === "kg" ? "kilograms" : "pounds"}</span>
          <input
            className="w-full min-w-0 rounded-control border border-line bg-fill py-2.5 text-center placeholder:text-ink-3 focus:border-accent focus:outline-none"
            inputMode="decimal"
            placeholder="0.0"
            value={text}
            aria-invalid={error !== null}
            aria-describedby={error ? "weight-error" : undefined}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              setError(null);
              setText(e.target.value);
            }}
          />
          <span className="shrink-0 font-sans text-callout font-medium tracking-normal text-ink-2" aria-hidden="true">
            {unit}
          </span>
        </label>
        <button type="button" className={step} onClick={() => nudge(1)} aria-label={`0.1 ${unit} heavier`}>
          <Plus className="size-5" aria-hidden="true" />
        </button>
      </div>
      {error ? (
        <p id="weight-error" role="alert" className="text-callout text-danger">
          {error}
        </p>
      ) : null}

      <div className="space-y-2.5">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Day">
          <button
            type="button"
            role="radio"
            aria-checked={!otherDay && date === today}
            className={chip(!otherDay && date === today)}
            onClick={() => {
              setOtherDay(false);
              setDate(today);
            }}
          >
            Today
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!otherDay && date === yesterday}
            className={chip(!otherDay && date === yesterday)}
            onClick={() => {
              setOtherDay(false);
              setDate(yesterday);
            }}
          >
            Yesterday
          </button>
          <button type="button" role="radio" aria-checked={otherDay} className={chip(otherDay)} onClick={() => setOtherDay(true)}>
            Another day
          </button>
        </div>
        {otherDay ? (
          <input
            type="date"
            aria-label="Day of the weigh-in"
            className="min-h-12 w-full rounded-control border border-line bg-fill px-4 text-body focus:border-accent focus:outline-none"
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        ) : null}
        {existing ? (
          <p className="text-callout text-ink-2">
            This replaces the {formatBodyWeight(existing.weight_kg, unit)} already logged for{" "}
            {date === today ? "today" : formatShort(date)}.
          </p>
        ) : null}
      </div>

      <Button type="submit" variant="primary" size="lg" className="w-full" loading={saving}>
        Save
      </Button>
    </form>
  );
}
