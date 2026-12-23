"use client";

import { Check, Snowflake } from "lucide-react";
import Link from "next/link";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { RollingNumber } from "@/components/ui/motion";
import { cn } from "@/lib/cn";
import { inHue } from "@/lib/habitLook";
import { WEEKDAY_LETTER, WEEKDAY_LONG, weekDates, weekdayOf } from "@/lib/dates";
import { DAY_COUNTS_AT, dayPercent, type DayInfo, type DayStatus } from "@/lib/day";

/**
 * The top of Today: the week as seven rings drawn straight on the page, today's filling as
 * the day goes, then one quiet line saying how far today has got and whether it counts yet.
 * The streak sits in the page header.
 */
export function DayHero({
  day,
  days,
  today,
  since,
}: {
  day: DayInfo;
  days: DayStatus[];
  today: string;
  /** The day the account was created. Earlier days are never shown as missed. */
  since: string;
}) {
  const pct = dayPercent(day.progress);
  const line = day.full
    ? "Today done"
    : day.complete
      ? "Today counts"
      : day.firstDay
        ? "Day one. Log one thing and it counts."
        : `done · counts at ${DAY_COUNTS_AT * 100}%`;

  return (
    <section style={inHue("day")} aria-label="Today's progress" data-tour="day" className="pt-2.5">
      <Link
        href="/progress?range=week"
        className="pressable block rounded-[20px]"
        aria-label="This week. Open your progress"
      >
        <ol className="flex justify-between px-0.5">
          {weekDates(today).map((date, i) => {
            const status = days.find((d) => d.date === date);
            const isToday = date === today;
            const future = date > today || date < since;
            const dow = weekdayOf(date);
            const state = status?.complete
              ? "complete"
              : status?.freeze_used
                ? "frozen"
                : isToday
                  ? "today"
                  : future
                    ? "upcoming"
                    : "open";
            const description = {
              complete: "complete",
              frozen: "streak freeze used",
              today: `in progress, ${pct}%`,
              upcoming: date < since ? "before you joined" : "upcoming",
              open: "not completed",
            }[state];
            return (
              <li
                key={date}
                className="fade-in flex w-10 flex-col items-center gap-2"
                style={{ animationDelay: `${i * 35}ms` }}
              >
                <span
                  className={cn("text-caption font-semibold leading-4", isToday ? "text-white" : "text-[#94969e]")}
                  aria-hidden="true"
                >
                  {WEEKDAY_LETTER[dow]}
                </span>
                <span className="sr-only">{`${WEEKDAY_LONG[dow]}${isToday ? ", today" : ""}: ${description}`}</span>
                <DayMarker state={state} progress={day.progress} />
              </li>
            );
          })}
        </ol>
      </Link>

      <p
        className="flex items-baseline justify-center gap-1.5 pt-3 text-caption text-ink-3"
        aria-label={`${pct}% of today done. ${day.complete ? "Today counts towards your streak" : day.firstDay ? "Log one thing and today counts" : `It counts at ${DAY_COUNTS_AT * 100}%`}.`}
      >
        {day.complete ? (
          <Check className="pop-in size-3.5 shrink-0 self-center text-accent" strokeWidth={3.5} aria-hidden="true" />
        ) : null}
        {!day.full && !(day.firstDay && !day.complete) ? (
          <span className="num text-callout leading-none text-ink-2" aria-hidden="true">
            <RollingNumber value={pct} />%
          </span>
        ) : null}
        <span aria-hidden="true">{line}</span>
      </p>
    </section>
  );
}

export function DayMarker({
  state,
  progress = 0,
}: {
  state: "complete" | "frozen" | "today" | "upcoming" | "open";
  progress?: number;
}) {
  if (state === "complete") {
    return (
      <span className="pop-in grid size-[30px] place-items-center rounded-full bg-accent" aria-hidden="true">
        <Check className="size-4 text-on-accent" strokeWidth={3.5} />
      </span>
    );
  }
  if (state === "frozen") {
    return (
      <span
        className="grid size-[30px] place-items-center rounded-full border-[3px] border-white/[0.16] text-ink-2"
        aria-hidden="true"
      >
        <Snowflake className="size-3.5" />
      </span>
    );
  }
  if (state === "today") {
    return (
      <span aria-hidden="true">
        <ProgressRing value={progress} size={30} stroke={3} track="rgb(255 255 255 / 0.16)" />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "size-[30px] rounded-full border-[3px]",
        state === "upcoming" ? "border-white/[0.07]" : "border-white/[0.16]",
      )}
      aria-hidden="true"
    />
  );
}
