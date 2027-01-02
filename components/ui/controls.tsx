"use client";

import { Minus, Plus } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { WEEKDAY_LETTER, WEEKDAY_LONG, WEEK_ORDER } from "@/lib/dates";
import { haptic } from "@/lib/haptics";

export function Stepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  label,
  size = "md",
}: {
  value: number;
  onChange: (next: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  label: string;
  size?: "md" | "lg";
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  const step_ = (n: number) => {
    haptic("selection");
    onChange(clamp(n));
  };
  const btn =
    "pressable grid size-12 shrink-0 place-items-center rounded-full bg-fill-strong border border-line text-ink disabled:opacity-40";
  return (
    <div className="flex items-center justify-between gap-3" role="group" aria-label={label}>
      <button
        type="button"
        className={btn}
        onClick={() => step_(value - step)}
        disabled={value <= min}
        aria-label={`Decrease ${label}`}
      >
        <Minus className="size-5" aria-hidden="true" />
      </button>
      <p className="flex items-baseline gap-1.5" aria-live="polite">
        <span className={cn("num font-bold", size === "lg" ? "text-display" : "text-title1")}>
          <span key={value} className="step-in">
            {value}
          </span>
        </span>
        {unit ? <span className="text-callout font-medium text-ink-2">{unit}</span> : null}
      </p>
      <button
        type="button"
        className={btn}
        onClick={() => step_(value + step)}
        disabled={value >= max}
        aria-label={`Increase ${label}`}
      >
        <Plus className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  label: string;
}) {
  const n = options.length;
  const at = options.findIndex((o) => o.value === value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="relative grid rounded-full bg-white/[0.05]"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {/* One pill that slides to the chosen option. */}
      {at >= 0 ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 rounded-full bg-white/[0.14] transition-transform duration-300 ease-out-quint motion-reduce:transition-none"
          style={{ width: `calc(100% / ${n})`, transform: `translateX(${at * 100}%)` }}
        />
      ) : null}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              if (!active) haptic("selection");
              onChange(o.value);
            }}
            className={cn(
              "pressable relative min-h-11 whitespace-nowrap rounded-full px-1 text-[0.9375rem] font-semibold transition-colors duration-200",
              active ? "text-white" : "text-[#a4a6ae]",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Toggle chip, 44px tall. */
export function Chip({
  selected,
  onClick,
  children,
  disabled,
}: {
  selected?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        haptic("selection");
        onClick?.();
      }}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        "pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-callout font-semibold disabled:opacity-40",
        selected ? "border-accent bg-accent-dim text-ink" : "border-line bg-fill text-ink-2",
      )}
    >
      {children}
    </button>
  );
}

export function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="block px-1 pb-2 text-callout font-medium text-ink-2">
      {children}
    </label>
  );
}

/** A full-width on/off row. Sits on glass or material, so it uses a plain fill. */
export function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        haptic("selection");
        onChange(!checked);
      }}
      className="pressable flex min-h-[58px] w-full items-center justify-between gap-3 rounded-tile border border-line bg-fill px-4 text-left"
    >
      <span>
        <span className="block text-body font-semibold">{label}</span>
        {hint ? <span className="block text-caption text-ink-3">{hint}</span> : null}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "relative h-8 w-[52px] shrink-0 rounded-full transition-colors duration-300",
          checked ? "bg-accent" : "bg-white/20",
        )}
      >
        <span
          className={cn(
            "absolute top-1 size-6 rounded-full bg-white shadow transition-[left] duration-300 ease-out-quint motion-reduce:transition-none",
            checked ? "left-6" : "left-1",
          )}
        />
      </span>
    </button>
  );
}

/** Seven round day toggles, Monday first. Days are 0 (Sunday) to 6 (Saturday). */
export function WeekdayPicker({
  value,
  onChange,
  label = "Scheduled days",
}: {
  value: number[];
  onChange: (next: number[]) => void;
  label?: string;
}) {
  return (
    <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={label}>
      {WEEK_ORDER.map((d) => {
        const on = value.includes(d);
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            aria-label={WEEKDAY_LONG[d]}
            onClick={() => {
              haptic("selection");
              onChange(on ? value.filter((x) => x !== d) : [...value, d]);
            }}
            className={cn(
              "pressable grid aspect-square min-h-11 place-items-center rounded-full border text-callout font-semibold",
              on ? "border-accent bg-accent-dim text-ink" : "border-line bg-fill text-ink-2",
            )}
          >
            {WEEKDAY_LETTER[d]}
          </button>
        );
      })}
    </div>
  );
}
