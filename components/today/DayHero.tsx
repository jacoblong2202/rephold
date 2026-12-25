"use client";

import { Check, Snowflake } from "lucide-react";
import Link from "next/link";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { cn } from "@/lib/cn";
import { inHue } from "@/lib/habitLook";
import { WEEKDAY_LETTER, WEEKDAY_LONG, weekDates, weekdayOf } from "@/lib/dates";
import { dayPercent, type DayInfo, type DayStatus } from "@/lib/day";

/**
 * The top of Today: the week as seven rings drawn straight on the page, today's filling as
 * the day goes. How far today has got is the card under it; the streak sits in the header.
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

  return (
    <section style={inHue("day")} aria-label="This week">
      <Link href="/progress?range=week" className="pressable block rounded-[20px]" aria-label="This week. Open your progress">
        <ol className="flex justify-between">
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
                className="fade-in flex w-8 flex-col items-center gap-1"
                style={{ animationDelay: `${i * 35}ms` }}
              >
                <span
                  className={cn("text-xs font-semibold leading-4", isToday ? "text-ink" : "text-ink-2")}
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
      <span className="pop-in grid size-8 place-items-center rounded-full bg-accent" aria-hidden="true">
        <Check className="size-4 text-on-accent" strokeWidth={3.5} />
      </span>
    );
  }
  if (state === "frozen") {
    return (
      <span
        className="grid size-8 place-items-center rounded-full border-4 border-white/20 text-ink-2"
        aria-hidden="true"
      >
        <Snowflake className="size-3.5" />
      </span>
    );
  }
  if (state === "today") {
    return (
      <span aria-hidden="true">
        <ProgressRing value={progress} size={32} stroke={4} track="rgb(245 245 242 / 0.2)" />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "size-8 rounded-full border-4",
        state === "upcoming" ? "border-white/10" : "border-white/20",
      )}
      aria-hidden="true"
    />
  );
}
