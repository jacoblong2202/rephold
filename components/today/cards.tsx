"use client";

import { RollingNumber } from "@/components/ui/motion";
import { Check, ChevronRight, Droplet, Drumstick, Minus, Snowflake, Wheat } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { cn } from "@/lib/cn";
import { WEEKDAY_LONG, weekdayOf } from "@/lib/dates";
import type { Habit } from "@/lib/day";
import { useStore } from "@/lib/store";
import { inHue } from "@/lib/habitLook";
import { formatAmount, isCounted } from "@/lib/habits";
import { countLabel } from "@/components/habits/Counter";
import { HabitIcon } from "@/components/habits/HabitIcon";

const TIME_LABEL: Record<string, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
  anytime: "Any time",
};
export const timeLabel = (t: string) => TIME_LABEL[t] ?? "Any time";

// ─────────────────────────────────────────────────────────── nutrition ──

/** What each macro is drawn in on Today, so the three read apart at a glance. */
export const MACRO = {
  protein: { name: "Protein", color: "#e8ae72", icon: Drumstick },
  carbs: { name: "Carbs", color: "#a99af0", icon: Wheat },
  fat: { name: "Fat", color: "#86d79a", icon: Droplet },
} as const;

/**
 * A dial: three quarters of a circle, open at the bottom, filled as far as `value` (0 to 1),
 * with whatever it is given sitting in the middle.
 */
export function Gauge({
  value,
  size,
  stroke,
  color,
  children,
}: {
  value: number;
  size: number;
  stroke: number;
  color: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const round = 2 * Math.PI * r;
  const sweep = round * 0.75;
  const share = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rotate-[135deg]">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgb(245 245 242 / 0.14)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${sweep} ${round}`}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${sweep * share} ${round}`}
          opacity={share > 0 ? 1 : 0}
          className="transition-[stroke-dasharray,opacity] duration-700 ease-out-quint"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** One macro: how much is left of its goal, and a dial of how far it has got. */
export function MacroTile({ kind, total, goal }: { kind: keyof typeof MACRO; total: number; goal: number | null }) {
  const { name, color, icon: Icon } = MACRO[kind];
  const left = goal === null ? null : goal - total;
  const shown = Math.round(left === null ? total : Math.abs(left));
  const word = left === null ? "eaten" : left >= 0 ? "left" : "over";
  return (
    <li
      className="flex min-w-0 flex-col items-center rounded-[18px] bg-[rgb(245_245_242/0.05)] px-1 pb-3 pt-2.5"
      aria-label={`${name}: ${shown} grams ${word}${goal === null ? "" : ` of ${goal}`}`}
    >
      <p className="num text-[1.125rem] leading-6" aria-hidden="true">
        <RollingNumber value={shown} />g
      </p>
      <p className="w-full truncate text-center text-xs leading-4 text-ink-2" aria-hidden="true">
        {name} {word}
      </p>
      <div className="pt-2">
        <Gauge value={goal ? total / goal : 0} size={52} stroke={5} color={color}>
          <Icon className="size-[18px]" style={{ color }} strokeWidth={2} />
        </Gauge>
      </div>
    </li>
  );
}

// ──────────────────────────────────────────────────── non-negotiables ──

/**
 * Today's non-negotiables as a list: each one's icon, its name, and a circle to tick. A count
 * fills its circle bit by bit and says how far it has got.
 */
export function HabitTiles({
  habits,
  ticked,
  amounts,
  done,
}: {
  habits: Habit[];
  ticked: Set<string>;
  /** What is logged so far for each counted habit. */
  amounts: Map<string, number>;
  done: number;
}) {
  return (
    <section
      aria-label={`Non-negotiables, ${done} of ${habits.length} done`}
      data-tour="habits"
      className="pane min-w-0 !px-3"
      style={inHue("signal")}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="eyebrow min-w-0 truncate !text-[0.6875rem] !tracking-[0.04em]">Non-negotiables</h2>
        <p
          key={done}
          className={cn(
            "num shrink-0 text-caption leading-[18px]",
            done === habits.length ? "bump text-accent" : "step-in text-ink-2",
          )}
          aria-hidden="true"
        >
          {done}/{habits.length}
        </p>
      </div>
      <ul className="pt-1.5">
        {habits.map((h, i) => (
          <li key={h.id} className="pop-in" style={{ animationDelay: `${120 + i * 45}ms` }}>
            <HabitRow habit={h} checked={ticked.has(h.id)} amount={amounts.get(h.id) ?? 0} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function HabitRow({ habit, checked, amount }: { habit: Habit; checked: boolean; amount: number }) {
  const { toggleHabit, setHabitAmount } = useStore();
  const counted = isCounted(habit) ? habit : null;
  const step = counted ? (counted.step ?? counted.target) : 0;
  const each = `${formatAmount(step)}${habit.unit ? ` ${habit.unit}` : ""}`;
  const share = checked ? 1 : counted ? Math.min(amount / counted.target, 1) : 0;
  const note = counted ? countLabel(counted, amount) : (habit.dose ?? timeLabel(habit.time_of_day));
  // A count under way shows how far it has got in place of the name.
  const caption =
    counted && amount > 0 && !checked ? `${formatAmount(amount)}${habit.unit ? ` ${habit.unit}` : ""}` : habit.name;
  // Counts the times it was done by hand while on screen, so the sparks answer a tap and not a page load.
  const [was, setWas] = useState(checked);
  const [bursts, setBursts] = useState(0);
  if (was !== checked) {
    setWas(checked);
    if (checked) setBursts((n) => n + 1);
  }

  return (
    <div className="relative flex items-center">
      {/* Once a count is under way, its icon becomes the way to take a step back off. */}
      {counted && amount > 0 ? (
        <button
          type="button"
          aria-label={`Take ${each} off ${habit.name}`}
          onClick={() => setHabitAmount(habit.id, amount - step)}
          className="pressable relative z-10 -ml-2.5 grid h-11 w-10 shrink-0 place-items-center"
        >
          <span className="pop-in grid size-5 place-items-center rounded-full bg-raised-2 text-ink shadow-[inset_0_0_0_1px_rgb(245_245_242/0.2)]">
            <Minus className="size-3" strokeWidth={2.8} aria-hidden="true" />
          </span>
        </button>
      ) : null}
      <button
        type="button"
        role={counted ? undefined : "checkbox"}
        aria-checked={counted ? undefined : checked}
        aria-label={counted ? `Add ${each} to ${habit.name}. ${note}` : `${habit.name}, ${note}`}
        onClick={() => (counted ? setHabitAmount(habit.id, amount + step) : toggleHabit(habit.id))}
        className="pressable flex min-h-11 min-w-0 flex-1 items-center gap-2 py-1.5 text-left"
      >
        {counted && amount > 0 ? null : <HabitIcon name={habit.name} className="size-5 shrink-0 text-ink" />}
        <span
          className="line-clamp-2 min-w-0 flex-1 text-[0.8125rem] font-semibold leading-4 [overflow-wrap:anywhere]"
        >
          <span key={caption} className={counted ? "step-in" : undefined}>
            {caption}
          </span>
        </span>
        <span
          key={checked ? "done" : "open"}
          className={cn(
            "relative grid size-6 shrink-0 place-items-center rounded-full transition-colors duration-300",
            checked ? "done-pulse bg-accent text-on-hue" : "shadow-[inset_0_0_0_2px_rgb(245_245_242/0.3)]",
          )}
        >
          {share > 0 && !checked ? (
            <span className="absolute inset-0">
              <ProgressRing value={share} size={24} stroke={2} track="transparent" />
            </span>
          ) : null}
          {checked && bursts > 0 ? <span key={bursts} className="burst absolute inset-0" aria-hidden="true" /> : null}
          {checked ? <Check className="tick-pop relative size-4" strokeWidth={3.2} aria-hidden="true" /> : null}
        </span>
      </button>
    </div>
  );
}

// ────────────────────────────────────────────────────────────── freeze ──

export function FreezeOffer({
  dates,
  streak,
  onUse,
  onDismiss,
}: {
  /** The missed days, oldest first. The last one is always yesterday. */
  dates: string[];
  streak: number;
  onUse: () => void;
  onDismiss: () => void;
}) {
  return (
    <section className="pane space-y-3" style={inHue("day")} aria-label="Streak freeze">
      <div className="flex items-start gap-3">
        <span className="round grid size-11 shrink-0 place-items-center rounded-full text-ink">
          <Snowflake className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-body font-semibold leading-5">Hold your {streak}-day streak</h2>
          <p className="pt-0.5 text-caption leading-[18px] text-ink-2">
            {dates.length === 1
              ? "Yesterday is still open. A freeze can cover it."
              : `${WEEKDAY_LONG[weekdayOf(dates[0])]} and yesterday are still open. Two freezes can cover them.`}{" "}
            You get two a week.
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button onClick={onUse} size="sm" className="flex-1">
          {dates.length === 1 ? "Use a freeze" : "Use two freezes"}
        </Button>
        <Button onClick={onDismiss} size="sm" variant="ghost" className="flex-1">
          Not now
        </Button>
      </div>
    </section>
  );
}

export function HabitsEmpty() {
  return (
    <Link href="/habits" className="pane pressable flex min-w-0 flex-col" data-tour="habits">
      <span className="eyebrow block truncate !text-[0.6875rem] !tracking-[0.04em]">Non-negotiables</span>
      <span className="block pt-3 text-body font-semibold leading-5">None yet</span>
      <span className="block pt-1 text-caption leading-[18px] text-ink-2">Add what you will do every day.</span>
      <span className="mt-auto flex items-center gap-0.5 pt-3 text-caption font-semibold text-accent">
        Add one
        <ChevronRight className="size-4" aria-hidden="true" />
      </span>
    </Link>
  );
}
