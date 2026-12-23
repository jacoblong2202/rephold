"use client";

import {
  animate,
  motion,
  Reorder,
  useDragControls,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import { GripVertical, Minus, Trash2 } from "lucide-react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { TickBox } from "@/components/ui/TickBox";
import { timeLabel } from "@/components/today/cards";
import { cn } from "@/lib/cn";
import { formatWeekdays } from "@/lib/dates";
import type { Habit } from "@/lib/day";
import { dueOn, formatAmount, habitStreak, historyFloor, isCounted, weekCells, type Cell } from "@/lib/habits";
import { inHue } from "@/lib/habitLook";
import { haptic } from "@/lib/haptics";
import { useStore } from "@/lib/store";
import { CountButtons } from "./Counter";
import { HabitIcon } from "./HabitIcon";

/** "Every day", "Weekdays", "Weekends", or the days spelled out. */
export function daysLabel(weekdays: number[]): string {
  const key = [...weekdays].sort().join("");
  if (key === "12345") return "Weekdays";
  if (key === "06") return "Weekends";
  return formatWeekdays(weekdays);
}

/** The time of day for a daily habit, its days for any other. */
export const scheduleLabel = (habit: Habit) =>
  habit.weekdays.length === 7 ? timeLabel(habit.time_of_day) : daysLabel(habit.weekdays);

export const streakLabel = (streak: { days: number; more: boolean }) =>
  `${streak.days}${streak.more ? "+" : ""} day streak`;

/** Monday to Sunday as seven small marks. Decorative: the row's label carries the count. */
function WeekDots({ cells }: { cells: Cell[] }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
      {cells.map((c) => (
        <span key={c.date} className="grid size-[7px] place-items-center">
          <span
            className={cn(
              "rounded-full transition-colors duration-300",
              c.state === "done" && "size-[7px] bg-accent",
              c.state === "open" && "size-[7px] bg-white/30",
              c.state === "ahead" && "size-[7px] bg-white/[0.12]",
              c.state === "off" && "size-[3px] bg-white/[0.12]",
            )}
          />
        </span>
      ))}
    </span>
  );
}

/** How far a row slides to show Delete, and the spring it settles with. */
const DELETE_WIDTH = 92;
const SETTLE = { type: "spring", stiffness: 520, damping: 44 } as const;

/** What a row needs to be swiped: whether it is the one showing Delete, and what Delete does. */
export type Swipe = {
  shown: boolean;
  onShown: (shown: boolean) => void;
  onDelete: () => void;
};

/**
 * A list row that slides left to show Delete, which comes in from the right edge with it.
 * Delete only asks: the page confirms before anything goes. Sliding back, or a tap on the
 * row, puts it away. Scrolling the page up and down is untouched.
 * Deleting is also in Edit, for anyone who can't swipe.
 */
function SwipeRow({
  name,
  swipe,
  className,
  style,
  children,
}: {
  name: string;
  swipe: Swipe;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const { shown, onShown, onDelete } = swipe;
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const buttonX = useTransform(x, (v) => v + DELETE_WIDTH);
  // Set while a finger is sliding the row, so lifting it isn't read as a tap on what is under it.
  const sliding = useRef(false);

  useEffect(() => {
    const run = animate(x, shown ? -DELETE_WIDTH : 0, reduced ? { duration: 0 } : SETTLE);
    return () => run.stop();
  }, [shown, reduced, x]);

  return (
    <li className={cn("relative overflow-hidden rounded-[22px]", className)} style={style}>
      <motion.div
        className="flex items-center"
        style={{ x, touchAction: "pan-y" }}
        drag="x"
        dragDirectionLock
        dragMomentum={false}
        dragConstraints={{ left: -DELETE_WIDTH, right: 0 }}
        dragElastic={{ left: 0.15, right: 0 }}
        onDragStart={() => {
          sliding.current = true;
        }}
        onDragEnd={(_, info) => {
          // A flick decides it; otherwise whichever side of halfway it was let go.
          const next = info.velocity.x < -250 ? true : info.velocity.x > 250 ? false : x.get() < -DELETE_WIDTH / 2;
          if (next !== shown) haptic("selection");
          animate(x, next ? -DELETE_WIDTH : 0, reduced ? { duration: 0 } : SETTLE);
          onShown(next);
          setTimeout(() => {
            sliding.current = false;
          }, 0);
        }}
        onClickCapture={(e) => {
          if (!sliding.current && !shown) return;
          e.preventDefault();
          e.stopPropagation();
          if (!sliding.current) onShown(false);
        }}
      >
        {children}
      </motion.div>
      <motion.button
        type="button"
        style={{ x: buttonX }}
        onClick={() => {
          haptic("warning");
          onDelete();
        }}
        tabIndex={shown ? 0 : -1}
        aria-hidden={!shown}
        aria-label={`Delete ${name}`}
        className="pressable absolute inset-y-1.5 right-1.5 flex w-[80px] flex-col items-center justify-center gap-1 rounded-[18px] bg-danger text-caption font-semibold text-on-hue"
      >
        <Trash2 className="size-5" aria-hidden="true" />
        Delete
      </motion.button>
    </li>
  );
}

/** A habit on the tracker: the row opens its history, the tick logs today. Swipe left to delete. */
export function TrackerRow({
  habit,
  ticked,
  amount,
  today,
  onOpen,
  swipe,
}: {
  habit: Habit;
  ticked: Set<string>;
  /** Today's amount, for a habit that counts towards a number. */
  amount: number;
  today: string;
  onOpen: () => void;
  swipe: Swipe;
}) {
  const { toggleHabit } = useStore();
  const counted = isCounted(habit) ? habit : null;
  const cells = weekCells(habit, ticked, today);
  const streak = habitStreak(habit, ticked, today, historyFloor(today));
  const checked = ticked.has(today);
  const done = cells.filter((c) => c.state === "done").length;
  const sofar = cells.filter((c) => c.state === "done" || c.state === "open").length;

  return (
    <SwipeRow name={habit.name} swipe={swipe} className="min-h-[76px]" style={inHue("habit")}>
      <span className="ml-3.5 grid shrink-0 place-items-center text-accent">
        <HabitIcon name={habit.name} className="size-6" />
      </span>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${habit.name}${habit.dose ? `, ${habit.dose}` : ""}. ${done} of ${sofar} ticked this week. Open history`}
        className="pressable flex min-h-[76px] min-w-0 flex-1 flex-col justify-center gap-2 rounded-[22px] pl-4 pr-2 text-left"
      >
        <span className="flex w-full min-w-0 items-baseline gap-2">
          <span className={cn("truncate text-body font-medium tracking-[-0.01em] transition-colors", checked && "text-ink-2")}>
            {habit.name}
          </span>
          {habit.dose ? <span className="shrink-0 text-callout text-ink-3">{habit.dose}</span> : null}
        </span>
        <span className="flex w-full min-w-0 items-center gap-2.5">
          <WeekDots cells={cells} />
          <span className="num truncate text-caption text-ink-3">
            {counted && (amount > 0 || streak.days < 2)
              ? // The row is narrow and the button shows when it is done, so today's amount is enough.
                `${formatAmount(amount)}${counted.unit ? ` ${counted.unit}` : ""}`
              : streak.days >= 2
                ? streakLabel(streak)
                : scheduleLabel(habit)}
          </span>
        </span>
      </button>
      {counted && (amount > 0 || dueOn(habit, today)) ? (
        <CountButtons habit={counted} amount={amount} />
      ) : checked || dueOn(habit, today) ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          aria-label={`${habit.name}, today`}
          onClick={() => toggleHabit(habit.id)}
          className="pressable grid size-14 shrink-0 place-items-center rounded-full"
        >
          <TickBox checked={checked} size={40} className="!border-[3px]" />
        </button>
      ) : (
        <span className="grid size-14 shrink-0 place-items-center text-ink-3">
          <Minus className="size-4" aria-hidden="true" />
          <span className="sr-only">Not one of its days today</span>
        </span>
      )}
    </SwipeRow>
  );
}

/** A paused habit: out of the day, history kept, one tap to bring it back. */
export function PausedRow({ habit, onOpen, swipe }: { habit: Habit; onOpen: () => void; swipe: Swipe }) {
  const { updateHabit } = useStore();
  return (
    <SwipeRow name={habit.name} swipe={swipe} className="min-h-[62px]">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${habit.name}, paused. Open history`}
        className="pressable flex min-h-[62px] min-w-0 flex-1 flex-col justify-center rounded-[22px] pl-3.5 pr-2 text-left active:bg-fill"
      >
        <span className="block w-full truncate text-body font-semibold text-ink-2">{habit.name}</span>
        <span className="block text-caption text-ink-3">{daysLabel(habit.weekdays)}</span>
      </button>
      <button
        type="button"
        onClick={() => {
          haptic("selection");
          void updateHabit(habit.id, { active: true });
        }}
        aria-label={`Resume ${habit.name}`}
        className="round pressable mr-2 inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-callout font-semibold"
      >
        Resume
      </button>
    </SwipeRow>
  );
}

/** A habit while arranging: tap to edit, drag the handle to move. */
export function ReorderRow({ habit, onEdit }: { habit: Habit; onEdit: () => void }) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={habit.id}
      dragListener={false}
      dragControls={controls}
      className="relative flex min-h-[62px] items-center rounded-[22px] bg-transparent"
      whileDrag={{
        scale: 1.02,
        backgroundColor: "rgb(40 46 56)",
        boxShadow: "0 12px 28px rgb(0 0 0 / 0.5)",
      }}
    >
      <button
        type="button"
        onClick={onEdit}
        className="pressable flex min-h-[62px] min-w-0 flex-1 items-center gap-3 rounded-[22px] pl-3.5 pr-1 text-left active:bg-fill"
        aria-label={`Edit ${habit.name}`}
      >
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className={cn("truncate text-body font-semibold", !habit.active && "text-ink-3")}>{habit.name}</span>
            {habit.dose ? <span className="shrink-0 text-callout text-ink-3">{habit.dose}</span> : null}
          </span>
          <span className="block truncate text-caption text-ink-3">
            {daysLabel(habit.weekdays)} · {timeLabel(habit.time_of_day)}
            {habit.active ? "" : " · Paused"}
          </span>
        </span>
      </button>
      <span
        role="img"
        aria-label={`Reorder ${habit.name}`}
        onPointerDown={(e) => {
          haptic("selection");
          controls.start(e);
        }}
        className="grid size-12 shrink-0 cursor-grab touch-none place-items-center text-ink-3 active:cursor-grabbing"
      >
        <GripVertical className="size-5" aria-hidden="true" />
      </span>
    </Reorder.Item>
  );
}
