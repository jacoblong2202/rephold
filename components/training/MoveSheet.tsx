"use client";

import { ChevronRight, Moon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/Sheet";
import { addDays, formatDayMonth, WEEKDAY_LONG, weekdayOf } from "@/lib/dates";
import type { Workout } from "@/lib/day";
import { moveChoices, scheduledFor } from "@/lib/schedule";
import { useStore } from "@/lib/store";

/** Puts one day's workout on another day, or skips it. The weekly plan stays as it is. */
export function MoveSheet({
  workout,
  date,
  onClose,
}: {
  /** The workout to move. Null keeps the sheet closed. */
  workout: Workout | null;
  date: string;
  onClose: () => void;
}) {
  return (
    <Sheet open={workout !== null} onClose={onClose} title={workout ? `Move ${workout.name}` : "Move workout"}>
      {workout ? <Choices workout={workout} date={date} onDone={onClose} /> : null}
    </Sheet>
  );
}

function Choices({ workout, date, onDone }: { workout: Workout; date: string; onDone: () => void }) {
  const { data, today, moveWorkout } = useStore();
  if (!data || !today) return null;
  const pick = (to: string | null) => {
    moveWorkout(workout.id, date, to);
    onDone();
  };
  const row = "pressable flex min-h-14 w-full items-center gap-3 rounded-tile px-2 text-left active:bg-fill";
  // A day that already has this workout can't take it twice.
  const choices = moveChoices(today, date)
    .map((d) => ({ date: d, planned: scheduledFor(data.workouts, data.moves, d) }))
    .filter(({ planned }) => !planned.some((w) => w.id === workout.id));

  return (
    <div className="space-y-3">
      <p className="text-callout text-ink-2">Just this once. Your weekly plan stays the same.</p>
      <ul className="-mx-2">
        {choices.map(({ date: to, planned }) => (
          <li key={to}>
            <button type="button" className={row} onClick={() => pick(to)}>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold">
                  {to === today ? "Today" : to === addDays(today, 1) ? "Tomorrow" : WEEKDAY_LONG[weekdayOf(to)]}
                  <span className="font-normal text-ink-3"> · {formatDayMonth(to)}</span>
                </span>
                <span className="block truncate text-caption text-ink-2">
                  {planned.length > 0 ? `Also has ${planned.map((w) => w.name).join(", ")}` : "Rest day"}
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
            </button>
          </li>
        ))}
        <li className="mt-1 border-t border-line pt-1">
          <button type="button" className={row} onClick={() => pick(null)}>
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">Skip it this time</span>
              <span className="block text-caption text-ink-2">The day becomes a rest day.</span>
            </span>
            <Moon className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </div>
  );
}
