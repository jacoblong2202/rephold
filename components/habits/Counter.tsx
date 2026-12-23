"use client";

import { Check, Minus, Plus } from "lucide-react";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { cn } from "@/lib/cn";
import type { Habit } from "@/lib/day";
import { formatAmount } from "@/lib/habits";
import { useStore } from "@/lib/store";

type Counted = Habit & { target: number };

/** "1,250 of 2,000 ml" */
export const countLabel = (habit: Counted, amount: number) =>
  `${formatAmount(amount)} of ${formatAmount(habit.target)}${habit.unit ? ` ${habit.unit}` : ""}`;

/** A thin bar for how far a counted habit has got. Decorative: the label beside it says the same. */
export function CountBar({ habit, amount }: { habit: Counted; amount: number }) {
  return (
    <span className="block h-1 w-full overflow-hidden rounded-full bg-fill-strong" aria-hidden="true">
      <span
        className="fill-in block h-full rounded-full bg-accent transition-[width] duration-500 ease-out-quint"
        style={{ width: `${Math.min(100, (amount / habit.target) * 100)}%` }}
      />
    </span>
  );
}

/**
 * Add one step, or take one off. One tap each, for today or for the day given. The plus is
 * the same 56px box as a row's tick, so the two line up in a list.
 */
export function CountButtons({ habit, amount, date }: { habit: Counted; amount: number; date?: string }) {
  const { setHabitAmount } = useStore();
  const step = habit.step ?? habit.target;
  const each = `${formatAmount(step)}${habit.unit ? ` ${habit.unit}` : ""}`;
  const done = amount >= habit.target;
  return (
    <span className="flex shrink-0 items-center">
      {amount > 0 ? (
        <button
          type="button"
          aria-label={`Take ${each} off ${habit.name}`}
          onClick={() => setHabitAmount(habit.id, amount - step, date)}
          className="pressable -mr-1.5 grid size-11 place-items-center rounded-full text-ink-2 active:bg-fill"
        >
          <Minus className="size-[18px]" aria-hidden="true" />
        </button>
      ) : null}
      <button
        type="button"
        aria-label={`Add ${each} to ${habit.name}`}
        onClick={() => setHabitAmount(habit.id, amount + step, date)}
        className="pressable grid size-14 place-items-center rounded-full"
      >
        {/* The ring fills a step at a time, and the circle fills when the count is reached. */}
        <span
          className={cn(
            "relative grid size-10 place-items-center rounded-full transition-colors duration-300",
            done ? "bg-accent text-on-accent" : "text-ink",
          )}
        >
          <span className="absolute inset-0">
            <ProgressRing
              value={Math.min(amount / habit.target, 1)}
              size={40}
              stroke={3}
              track={done ? "transparent" : "rgb(255 255 255 / 0.18)"}
            />
          </span>
          {done ? (
            <Check className="pop-in relative size-[18px]" strokeWidth={3} aria-hidden="true" />
          ) : (
            <Plus className="relative size-[18px]" aria-hidden="true" />
          )}
        </span>
      </button>
    </span>
  );
}
