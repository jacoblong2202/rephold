"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@/lib/cn";
import { addDays, fromISO, WEEKDAY_LETTER, weekdayOf, WEEK_ORDER } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import { weeksOf, type Period, type Tally } from "@/lib/overview";

/** off: nothing was due. 0: due and open. 1 to 3: part done. 4: all done. */
export type Level = "off" | 0 | 1 | 2 | 3 | 4;

/** One hue, dim to bright: the brighter the square, the more of that day was done. */
const TONE: Record<Level, string> = {
  off: "bg-white/[0.035]",
  0: "bg-white/[0.11]",
  1: "bg-accent/25",
  2: "bg-accent/45",
  3: "bg-accent/70",
  4: "bg-accent",
};

export function levelOf(tally: Tally | undefined): Level {
  if (!tally || tally.due === 0) return "off";
  if (tally.done === 0) return 0;
  const share = tally.done / tally.due;
  return share >= 1 ? 4 : share >= 0.67 ? 3 : share >= 0.34 ? 2 : 1;
}

const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "short" });
const monthOf = (week: (string | null)[]) => {
  const date = week.find((d) => d !== null);
  return date ? monthFmt.format(fromISO(date)) : "";
};

/**
 * The range as small squares, one a day. A week is one row, a month is a calendar, and
 * anything longer runs a column a week. A year is cut in two so its squares stay readable.
 * With `onPick`, a finger can run across it to read any day.
 */
export function DaySquares({
  period,
  level,
  label,
  picked,
  onPick,
  compact = false,
}: {
  period: Period;
  level: (date: string) => Level;
  /** The whole grid in words. */
  label: string;
  picked?: string;
  onPick?: (date: string) => void;
  /** Small fixed squares for a month, so something can sit beside it. */
  compact?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const weeks = weeksOf(period);

  const square = (date: string | null, key: string, radius: string) => (
    <span
      key={key}
      data-date={date ?? undefined}
      className={cn(
        "aspect-square w-full",
        radius,
        date === null ? "" : TONE[level(date)],
        date !== null &&
          (onPick ? date === picked : date === period.to) &&
          cn("outline outline-[1.5px] outline-offset-1", onPick ? "outline-ink" : "outline-ink-3"),
      )}
    />
  );

  let grid;
  if (period.span === "week") {
    grid = (
      <div className="grid grid-cols-7 gap-1.5">
        {period.buckets.map((b) => (
          <span key={b.from} className="space-y-1.5">
            <span className="block text-center text-caption leading-none text-ink-2">
              {WEEKDAY_LETTER[weekdayOf(b.from)]}
            </span>
            {square(b.from, b.from, "block rounded-[10px]")}
          </span>
        ))}
      </div>
    );
  } else if (period.span === "month") {
    grid = (
      <div
        className={cn("grid", compact ? "w-[206px] gap-[5px]" : "gap-1.5")}
        style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}
      >
        {WEEK_ORDER.map((dow) => (
          <span key={`h${dow}`} className="text-center text-[11px] leading-4 text-ink-3">
            {WEEKDAY_LETTER[dow]}
          </span>
        ))}
        {weeks.flatMap((week, w) =>
          week.map((date, d) => square(date, `${w}:${d}`, compact ? "rounded-[6px]" : "rounded-[9px]")),
        )}
      </div>
    );
  } else {
    const year = period.span === "year";
    const half = year ? Math.ceil(weeks.length / 2) : weeks.length;
    const blocks = year ? [weeks.slice(0, half), weeks.slice(half)] : [weeks];
    const template = { gridTemplateColumns: `12px repeat(${half}, minmax(0, 1fr))` };
    const gap = year ? "gap-[2.5px]" : "gap-1";
    grid = (
      <div className="space-y-3">
        {blocks.map((block, b) => (
          <div key={b} className="space-y-1">
            <div className={cn("grid", gap)} style={template}>
              <span />
              {block.map((week, i) => {
                const name = monthOf(week);
                // A month is named over its first column, unless the edge would cut the name off.
                const show = name !== (i > 0 ? monthOf(block[i - 1]) : "") && i < block.length - 1;
                // The first column can be the tail of a month whose name would run into the next.
                const crowded =
                  i === 0 && block.length > 2 && (monthOf(block[1]) !== name || (year && monthOf(block[2]) !== name));
                return (
                  <span key={i} className="h-4 overflow-visible whitespace-nowrap text-[11px] leading-4 text-ink-3">
                    {show && !crowded ? name : ""}
                  </span>
                );
              })}
            </div>
            <div className={cn("grid grid-flow-col grid-rows-7", gap)} style={template}>
              {WEEK_ORDER.map((dow, i) => (
                <span key={dow} className="grid place-items-center text-[10px] leading-none text-ink-3">
                  {year && i % 2 === 1 ? "" : WEEKDAY_LETTER[dow]}
                </span>
              ))}
              {block.flatMap((week, w) =>
                week.map((date, d) => square(date, `${w}:${d}`, year ? "rounded-[3px]" : "rounded-[5px]")),
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!onPick) {
    return (
      <div role="img" aria-label={label}>
        {grid}
      </div>
    );
  }

  const at = (e: PointerEvent<HTMLDivElement>) => {
    const date = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-date]");
    if (!date || !root.current?.contains(date) || date.dataset.date === picked) return;
    haptic("selection");
    onPick(date.dataset.date!);
  };
  const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!picked || !(e.key in step)) return;
    e.preventDefault();
    const next = addDays(picked, step[e.key]);
    if (next >= period.from && next <= period.to) onPick(next);
  };
  return (
    <div
      ref={root}
      role="group"
      tabIndex={0}
      aria-label={`${label}. Use the arrow keys to read each day`}
      className="touch-pan-y"
      onPointerDown={at}
      onPointerMove={(e) => {
        if (e.buttons > 0 || e.pointerType === "touch") at(e);
      }}
      onKeyDown={onKeyDown}
    >
      {grid}
    </div>
  );
}

/** What the shades mean. */
export function SquaresKey({ shades = true }: { shades?: boolean }) {
  return (
    <p className="flex items-center gap-1.5 text-caption text-ink-2" aria-hidden="true">
      {shades ? "Less" : "Open"}
      {(shades ? ([0, 1, 2, 3, 4] as const) : ([0, 4] as const)).map((l) => (
        <span key={l} className={cn("size-2.5 rounded-[3px]", TONE[l])} />
      ))}
      {shades ? "All done" : "Done"}
    </p>
  );
}
