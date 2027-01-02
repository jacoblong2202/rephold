"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BadgesMark } from "@/components/milestones/BadgeMark";
import { IconButton } from "@/components/ui/Button";
import { FlameMark } from "@/components/ui/FlameMark";
import { Check, ChevronRight, Share, Snowflake } from "@/components/ui/icons";
import { ErrorState, Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { longestStreak } from "@/lib/badges";
import { cn } from "@/lib/cn";
import { addDays, formatDayMonth, WEEK_ORDER, WEEKDAY_LETTER, weekStart } from "@/lib/dates";
import { FREEZES_A_WEEK, freezesLeft } from "@/lib/day";
import { useStore } from "@/lib/store";

/** How many weeks of days the page shows, this week last. */
const WEEKS = 5;
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

/**
 * The streak on its own page: how long it is, whether today is in it yet, the last few weeks
 * day by day, and the rules that keep it going. Opened from the flame on Home and on Progress.
 */
export function StreakScreen() {
  const { status, data, day, days: history, streak, today, reload, toast } = useStore();
  const backHref = useSearchParams().get("from") === "progress" ? "/progress" : "/";

  if (status === "error") {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Streak" backHref={backHref} />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }
  if (status === "loading" || !data || !day || !today) {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Streak" backHref={backHref} />
        <div role="status" aria-label="Loading your streak" className="space-y-3">
          <Skeleton className="mx-auto mt-4 size-[120px] !rounded-full" />
          <Skeleton className="h-[86px] w-full !rounded-[22px]" />
          <Skeleton className="h-[260px] w-full !rounded-[26px]" />
        </div>
      </Screen>
    );
  }

  const longest = Math.max(streak, longestStreak(history));
  const free = freezesLeft(history, today);
  const byDate = new Map(history.map((d) => [d.date, d]));
  // Today counts the moment something is logged, before the day's row is saved.
  const counted = (date: string) => (date === today ? day.complete : Boolean(byDate.get(date)?.complete));
  const frozen = (date: string) => !counted(date) && Boolean(byDate.get(date)?.freeze_used);
  const first = addDays(weekStart(today), -7 * (WEEKS - 1));
  const weeks = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
  const joined = data.profile.created_at.slice(0, 10);

  async function share() {
    const text = `${days(streak)} in a row on RepHold.`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast({ title: "Copied" });
      }
    } catch {
      // Closing the share sheet is not a failure.
    }
  }

  return (
    <Screen tabbed={false} className="pb-[calc(var(--float-bottom)+104px)]">
      <SubHeader
        title="Streak"
        backHref={backHref}
        trailing={
          <IconButton label="Share your streak" onClick={() => void share()}>
            <Share className="size-5" aria-hidden="true" />
          </IconButton>
        }
      />

      <section className="flex flex-col items-center gap-1 pb-2 pt-3 text-center" aria-label={`${days(streak)} streak`}>
        <FlameMark size={120} lit={streak > 0} className={streak > 0 ? undefined : "text-ink-3"} />
        <p className="num hero-in pt-1 text-[3.5rem] leading-[3.5rem]" aria-hidden="true">
          {streak}
        </p>
        <p className="text-headline font-semibold" aria-hidden="true">
          Day streak
        </p>
        <p className="max-w-[280px] pt-1 text-callout text-ink-2" role="status">
          {day.complete
            ? "Today is in. Come back tomorrow to keep it going."
            : streak > 0
              ? "Log a meal or finish a workout today to keep it going."
              : "Log a meal or finish a workout today to start one."}
        </p>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <div className="pane flex items-center gap-3 !rounded-[22px] !p-4">
          <FlameMark size={28} lit={longest > 0} className="shrink-0 text-ink-3" />
          <p className="min-w-0">
            <span className="num block text-[1.25rem] leading-6">{days(longest)}</span>
            <span className="block text-caption text-ink-2">Longest streak</span>
          </p>
        </div>
        <div className="pane flex items-center gap-3 !rounded-[22px] !p-4">
          <span className="grid size-7 shrink-0 place-items-center text-run" aria-hidden="true">
            <Snowflake className="size-6" />
          </span>
          <p className="min-w-0">
            <span className="num block text-[1.25rem] leading-6">
              {free} of {FREEZES_A_WEEK}
            </span>
            <span className="block text-caption text-ink-2">Freezes left this week</span>
          </p>
        </div>
      </div>

      <section className="pane !rounded-[26px] !px-4 !py-5" aria-label={`The last ${WEEKS} weeks`}>
        <ol className="grid grid-cols-7 pb-2" aria-hidden="true">
          {WEEK_ORDER.map((dow) => (
            <li key={dow} className="text-center text-xs font-semibold text-ink-3">
              {WEEKDAY_LETTER[dow]}
            </li>
          ))}
        </ol>
        <ol className="space-y-2">
          {weeks.map((week) => (
            <li key={week[0]}>
              <ol className="grid grid-cols-7">
                {week.map((date) => {
                  const done = counted(date);
                  const held = frozen(date);
                  const ahead = date > today;
                  const before = date < joined;
                  return (
                    <li
                      key={date}
                      className="flex flex-col items-center gap-1"
                      aria-label={`${formatDayMonth(date)}: ${
                        done ? "counted" : held ? "frozen" : ahead ? "to come" : date === today ? "not yet" : "missed"
                      }`}
                    >
                      <span
                        className={cn(
                          "grid size-9 place-items-center rounded-full",
                          done
                            ? "bg-[var(--color-signal)] text-on-hue"
                            : held
                              ? "bg-[color-mix(in_oklab,var(--color-run)_22%,transparent)] text-run"
                              : date === today
                                ? "border-2 border-dashed border-line-strong"
                                : "bg-white/[0.06]",
                          (ahead || before) && "opacity-40",
                        )}
                        aria-hidden="true"
                      >
                        {done ? <Check className="size-4" /> : held ? <Snowflake className="size-4" /> : null}
                      </span>
                      <span
                        className={cn("num text-[0.6875rem] leading-3", date === today ? "font-bold text-ink" : "text-ink-3")}
                        aria-hidden="true"
                      >
                        {Number(date.slice(8))}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </li>
          ))}
        </ol>
      </section>

      <section className="pane space-y-3 !rounded-[22px]" aria-label="How the streak works">
        <h2 className="text-headline font-semibold">How it works</h2>
        <ul className="space-y-2.5 text-callout text-ink-2">
          <li className="flex gap-3">
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-[var(--color-signal)] text-on-hue" aria-hidden="true">
              <Check className="size-3" />
            </span>
            A day counts when you log any food, or finish a workout or a run.
          </li>
          <li className="flex gap-3">
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center text-run" aria-hidden="true">
              <Snowflake className="size-4" />
            </span>
            Miss a day and a freeze can hold the streak. You get {FREEZES_A_WEEK} a week, offered on Home.
          </li>
        </ul>
      </section>

      <Link href="/milestones" className="pane pressable flex items-center gap-3 !rounded-[22px] !p-4">
        <BadgesMark size={40} />
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">Badges</span>
          <span className="block text-caption text-ink-2">Everything you have earned, and what is next</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden="true" />
      </Link>
    </Screen>
  );
}
