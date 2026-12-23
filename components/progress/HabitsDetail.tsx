"use client";

import { Check, ChevronRight, Circle } from "lucide-react";
import { useState } from "react";
import { HabitIcon } from "@/components/habits/HabitIcon";
import { daysLabel } from "@/components/habits/HabitRow";
import { Stat } from "@/components/ui/Stat";
import { formatShort } from "@/lib/dates";
import { inHue } from "@/lib/habitLook";
import { habitStreak, historyFloor, scheduledOn } from "@/lib/habits";
import { percentOf, type HabitOverview, type HabitRate, type Period } from "@/lib/overview";
import { DaySquares, levelOf, SquaresKey } from "./DaySquares";
import { Block, Loading, plural, whole, type Loaded } from "./parts";

/** Every habit's days in the range: all of them together, then each on its own. */
export function HabitsDetail({
  period,
  today,
  ticked,
  overview,
  onHabit,
}: {
  period: Period;
  today: string;
  ticked: Map<string, Set<string>>;
  overview: Loaded<HabitOverview>;
  onHabit: (id: string) => void;
}) {
  const [picked, setPicked] = useState(today);

  if (overview === undefined) return <Loading label="Loading habits" className="h-64" />;
  if (overview === null) {
    return <p className="text-callout text-ink-2">Couldn&apos;t load your habits. Check your connection.</p>;
  }
  if (overview.rows.length === 0) {
    return <p className="text-callout text-ink-2">Add a habit on the Habits tab and its days fill in here.</p>;
  }

  // A shorter range can leave the picked day outside it.
  const day = picked >= period.from ? picked : today;
  const onDay = overview.byDate.get(day);
  const thatDay = overview.rows
    .map((r) => r.habit)
    .filter((h) => ticked.get(h.id)?.has(day) || (h.active && scheduledOn(h, day)));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Done" value={overview.due === 0 ? "–" : `${percentOf(overview)}%`} />
        <Stat label="Ticks" value={whole(overview.done)} unit={`of ${whole(overview.due)}`} />
        <Stat label={overview.fullDays === 1 ? "Full day" : "Full days"} value={whole(overview.fullDays)} />
      </div>

      <Block title="All habits" trailing={<SquaresKey />}>
        <DaySquares
          period={period}
          level={(d) => levelOf(overview.byDate.get(d))}
          label={`${overview.done} of ${plural(overview.due, "tick")} done ${period.phrase}`}
          picked={day}
          onPick={setPicked}
        />
        <div className="space-y-2.5 border-t border-line pt-3">
          <p className="flex items-baseline justify-between gap-3 text-callout" aria-live="polite">
            <span className="font-semibold">{day === today ? "Today" : formatShort(day)}</span>
            <span className="num text-ink-2">{onDay ? `${onDay.done} of ${onDay.due} done` : "Nothing due"}</span>
          </p>
          {thatDay.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {thatDay.map((h) => {
                const done = ticked.get(h.id)?.has(day);
                return (
                  <li
                    key={h.id}
                    style={inHue("habit")}
                    className={`inline-flex max-w-full items-center gap-1.5 rounded-full border border-line py-1 pl-2 pr-3 text-caption font-medium ${done ? "bg-accent-dim text-ink" : "text-ink-2"}`}
                  >
                    {done ? (
                      <Check className="size-3.5 shrink-0 text-accent" strokeWidth={3} aria-hidden="true" />
                    ) : (
                      <Circle className="size-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                    )}
                    <span className="truncate">{h.name}</span>
                    <span className="sr-only">{done ? ", done" : ", open"}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      </Block>

      <h3 className="px-1 pt-2 text-headline font-semibold">Each habit</h3>
      {overview.rows.map((rate) => (
        <HabitCard
          key={rate.habit.id}
          rate={rate}
          period={period}
          today={today}
          on={ticked.get(rate.habit.id)}
          onOpen={() => onHabit(rate.habit.id)}
        />
      ))}
    </div>
  );
}

const NONE = new Set<string>();

function HabitCard({
  rate,
  period,
  today,
  on = NONE,
  onOpen,
}: {
  rate: HabitRate;
  period: Period;
  today: string;
  on?: Set<string>;
  onOpen: () => void;
}) {
  const { habit, done, due } = rate;
  const streak = habitStreak(habit, on, today, historyFloor(today));
  return (
    <section
      className="relative rounded-tile border border-line bg-fill p-4 transition-transform duration-300 ease-out-quint has-[>button:active]:scale-[0.985]"
      style={inHue("habit")}
      aria-label={habit.name}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${habit.name}. Open its history`}
        className="absolute inset-0 rounded-tile active:bg-white/[0.03]"
      />
      <div className="pointer-events-none relative space-y-3.5">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/18 text-accent">
            <HabitIcon name={habit.name} className="size-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <h4 className="truncate text-body font-semibold leading-tight">{habit.name}</h4>
            <p className="truncate text-caption text-ink-2">
              {[habit.dose, daysLabel(habit.weekdays), habit.active ? null : "Paused"].filter(Boolean).join(" · ")}
            </p>
          </div>
          <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Finished" value={whole(done)} unit={done === 1 ? "day" : "days"} />
          <Stat label="Completed" value={due === 0 ? "–" : `${percentOf(rate)}%`} />
          <Stat
            label="Streak"
            value={`${streak.days}${streak.more ? "+" : ""}`}
            unit={streak.days === 1 ? "day" : "days"}
          />
        </div>
        <DaySquares
          period={period}
          level={(d) => (on.has(d) ? 4 : scheduledOn(habit, d) ? 0 : "off")}
          label={`${done} of ${plural(due, "day")} done ${period.phrase}`}
        />
      </div>
    </section>
  );
}
