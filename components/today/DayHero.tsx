"use client";

import { Snowflake } from "@/components/ui/icons";
import Link from "next/link";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { cn } from "@/lib/cn";
import { inHue } from "@/lib/habitLook";
import { fromISO, WEEKDAY_LONG, WEEKDAY_SHORT, weekDates, weekdayOf } from "@/lib/dates";
import { computeDay, dayPercent, type DayInfo, type DayInput, type DayStatus } from "@/lib/day";

/**
 * The top of Home: the week as seven rings drawn straight on the page, each with its date inside,
 * today's in its own lit cell and filling as the day goes. An earlier day that wasn't finished
 * keeps the part that was done, a little dimmer than today's. The streak sits in the header.
 */
export function DayHero({
  day,
  days,
  today,
  since,
  data,
}: {
  day: DayInfo;
  /** What was logged, to work out how far each earlier day got. */
  data: DayInput;
  days: DayStatus[];
  today: string;
  /** The day the account was created. Earlier days are never shown as missed. */
  since: string;
}) {
  const pct = dayPercent(day.progress);

  return (
    <section style={inHue("day")} aria-label="This week" data-tour="day">
      <Link href="/progress?range=week" className="pressable block rounded-[20px]" aria-label="This week. Open your progress">
        <ol className="grid grid-cols-7">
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
            // How far an unfinished earlier day got. Today's comes live from the store.
            const past = state === "open" ? computeDay(data, date).progress : 0;
            const description = {
              complete: "complete",
              frozen: "streak freeze used",
              today: `in progress, ${pct}%`,
              upcoming: date < since ? "before you joined" : "upcoming",
              open: past > 0 ? `${dayPercent(past)}% done` : "not completed",
            }[state];
            return (
              <li
                key={date}
                className={cn("fade-in flex flex-col items-center gap-1.5 rounded-2xl py-2", isToday && "bg-white/10")}
                style={{ animationDelay: `${i * 35}ms` }}
              >
                <span
                  className={cn("text-xs font-semibold leading-4", isToday ? "text-ink" : "text-ink-2")}
                  aria-hidden="true"
                >
                  {WEEKDAY_SHORT[dow]}
                </span>
                <span className="sr-only">{`${WEEKDAY_LONG[dow]}${isToday ? ", today" : ""}: ${description}`}</span>
                <DayMarker state={state} progress={isToday ? day.progress : past} date={fromISO(date).getDate()} />
              </li>
            );
          })}
        </ol>
      </Link>
    </section>
  );
}

const SIZE = 36;
const TRACK = "rgb(245 245 242 / 0.2)";

/** One day of the week: a ring with the date inside, filled as far as the day got. */
export function DayMarker({
  state,
  progress = 0,
  date,
}: {
  state: "complete" | "frozen" | "today" | "upcoming" | "open";
  progress?: number;
  date: number;
}) {
  if (state === "frozen") {
    return (
      <span className="grid size-9 place-items-center rounded-full border-[3.5px] border-white/20 text-ink-2" aria-hidden="true">
        <Snowflake className="size-3.5" />
      </span>
    );
  }
  const share = state === "complete" ? 1 : state === "today" || state === "open" ? progress : 0;
  return (
    <span className={cn(state === "open" && "opacity-70")} aria-hidden="true">
      <ProgressRing value={share} size={SIZE} stroke={3.5} track={state === "upcoming" ? "rgb(245 245 242 / 0.1)" : TRACK}>
        <span className={cn("num text-[0.9375rem] leading-none", state === "upcoming" ? "text-ink-3" : "text-ink")}>{date}</span>
      </ProgressRing>
    </span>
  );
}
