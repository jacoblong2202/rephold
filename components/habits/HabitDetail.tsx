"use client";

import { inHue } from "@/lib/habitLook";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Stat } from "@/components/ui/Stat";
import { TickBox } from "@/components/ui/TickBox";
import { timeLabel } from "@/components/today/cards";
import { cn } from "@/lib/cn";
import { fromISO, WEEKDAY_LETTER, WEEKDAY_LONG, weekdayOf } from "@/lib/dates";
import type { Habit } from "@/lib/day";
import {
  amountOn,
  bestStreak,
  habitStreak,
  historyFloor,
  historyGrid,
  isCounted,
  monthCount,
  tickedDates,
  weekCells,
  type Cell,
} from "@/lib/habits";
import { useStore } from "@/lib/store";
import { CountBar, CountButtons, countLabel } from "./Counter";
import { daysLabel } from "./HabitRow";

const GRID_WEEKS = 16;
const monthFmt = new Intl.DateTimeFormat(undefined, { month: "short" });

/**
 * A habit's history: this week (which can be corrected), its runs, and the last 16 weeks.
 * Without `onEdit` it is history only, as on the Progress page.
 */
export function HabitDetail({ habit, onEdit }: { habit: Habit; onEdit?: () => void }) {
  const { data, today, toggleHabit } = useStore();
  if (!data || !today) return null;

  const ticked = tickedDates(habit, data.habitLogs);
  const floor = historyFloor(today);
  const week = weekCells(habit, ticked, today);
  const streak = habitStreak(habit, ticked, today, floor);
  const best = bestStreak(habit, ticked, today, floor);
  const month = monthCount(habit, ticked, today);
  const counted = isCounted(habit) ? habit : null;
  const amount = amountOn(habit, data.habitLogs, today);

  return (
    <div className="space-y-5" style={inHue("habit")}>
      <p className="-mt-1 text-callout text-ink-2">
        {[habit.dose, daysLabel(habit.weekdays), timeLabel(habit.time_of_day), habit.active ? null : "Paused"]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {counted ? (
        <section
          aria-label="Today"
          className="flex items-center gap-2 rounded-tile border border-line bg-fill py-1.5 pl-4 pr-1"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="flex items-baseline justify-between gap-2">
              <span className="text-callout font-medium text-ink-2">Today</span>
              <span className="num text-callout font-semibold">{countLabel(counted, amount)}</span>
            </p>
            <CountBar habit={counted} amount={amount} />
          </div>
          <CountButtons habit={counted} amount={amount} />
        </section>
      ) : null}

      <section aria-label="This week" className="space-y-2">
        <div className="grid grid-cols-7 gap-1">
          {week.map((c) => (
            <DayButton key={c.date} cell={c} onToggle={() => toggleHabit(habit.id, c.date)} />
          ))}
        </div>
        <p className="px-1 text-caption text-ink-3">
          {counted
            ? "Tap a day this week to mark it as reached, or clear it."
            : "Tap a day this week to tick it or clear it."}
        </p>
      </section>

      <div className="grid grid-cols-3 gap-2">
        <Stat
          label="Streak"
          value={`${streak.days}${streak.more ? "+" : ""}`}
          unit={streak.days === 1 ? "day" : "days"}
        />
        <Stat label="Best run" value={String(best)} unit={best === 1 ? "day" : "days"} />
        <Stat label="This month" value={String(month.done)} unit={`of ${month.due}`} />
      </div>

      <History habit={habit} ticked={ticked} today={today} />

      {onEdit ? (
        <Button variant="fill" className="w-full" onClick={onEdit}>
          <Pencil className="size-4" aria-hidden="true" />
          Edit
        </Button>
      ) : null}
    </div>
  );
}

function DayButton({ cell, onToggle }: { cell: Cell; onToggle: () => void }) {
  const dow = weekdayOf(cell.date);
  const on = cell.state === "done";
  // A ticked day can always be cleared; an open one can be ticked. Days ahead and
  // days that aren't the habit's are shown, not pressed.
  const can = on || cell.state === "open";
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={`${WEEKDAY_LONG[dow]}${cell.today ? ", today" : ""}${
        cell.state === "off" ? ", not one of its days" : cell.state === "ahead" ? ", still to come" : ""
      }`}
      disabled={!can}
      onClick={onToggle}
      className="pressable flex min-h-[68px] flex-col items-center justify-center gap-2 rounded-[18px] active:bg-fill disabled:active:bg-transparent"
    >
      <span className={cn("text-caption font-semibold", cell.today ? "text-ink" : "text-ink-3")}>
        {WEEKDAY_LETTER[dow]}
      </span>
      {can ? (
        <TickBox checked={on} size={32} />
      ) : (
        <span className="grid size-8 place-items-center" aria-hidden="true">
          <span
            className={
              cell.state === "off"
                ? "size-1.5 rounded-full bg-fill-strong"
                : "size-8 rounded-full border-2 border-dashed border-line"
            }
          />
        </span>
      )}
    </button>
  );
}

function History({ habit, ticked, today }: { habit: Habit; ticked: Set<string>; today: string }) {
  const columns = historyGrid(habit, ticked, today, GRID_WEEKS);
  const cells = columns.flat();
  const done = cells.filter((c) => c.state === "done").length;
  const counted = cells.filter((c) => c.state === "done" || c.state === "open").length;
  const template = { gridTemplateColumns: `14px repeat(${GRID_WEEKS}, minmax(0, 1fr))` };

  // Name a month above the first column that starts in it.
  // The first column gives way when the next month starts too close for both names to fit.
  const monthAt = (i: number) => fromISO(columns[i][0].date).getMonth();
  const months = columns.map((column, i) => {
    if (i === 0 && (monthAt(1) !== monthAt(0) || monthAt(2) !== monthAt(0))) return "";
    const month = fromISO(column[0].date).getMonth();
    const before = i > 0 ? fromISO(columns[i - 1][0].date).getMonth() : -1;
    return month !== before && i < GRID_WEEKS - 1 ? monthFmt.format(fromISO(column[0].date)) : "";
  });

  return (
    <section className="space-y-2" aria-label={`Last ${GRID_WEEKS} weeks`}>
      <div className="flex items-baseline justify-between px-1">
        <h3 className="text-callout font-medium text-ink-2">Last {GRID_WEEKS} weeks</h3>
        <p className="num text-caption text-ink-3">
          {done} of {counted} days
        </p>
      </div>
      <div aria-hidden="true" className="space-y-1">
        <div className="grid gap-1" style={template}>
          <span />
          {months.map((name, i) => (
            <span key={i} className="h-4 overflow-visible whitespace-nowrap text-[11px] leading-4 text-ink-3">
              {name}
            </span>
          ))}
        </div>
        <div className="grid grid-flow-col grid-rows-7 gap-1" style={template}>
          {columns[0].map((c) => (
            <span key={`day-${c.date}`} className="grid place-items-center text-[10px] leading-none text-ink-3">
              {WEEKDAY_LETTER[weekdayOf(c.date)]}
            </span>
          ))}
          {cells.map((c) => (
            <span
              key={c.date}
              className={cn(
                "aspect-square rounded-[5px]",
                c.state === "done" && "bg-accent",
                c.state === "open" && "bg-fill-strong",
                c.state === "off" && "bg-white/[0.03]",
                c.state === "ahead" && "border border-line",
                c.today && "outline outline-[1.5px] outline-offset-1 outline-ink-2",
              )}
            />
          ))}
        </div>
      </div>
      <p className="flex items-center gap-4 px-1 text-caption text-ink-3" aria-hidden="true">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-accent" />
          Ticked
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-fill-strong" />
          Open
        </span>
      </p>
    </section>
  );
}
