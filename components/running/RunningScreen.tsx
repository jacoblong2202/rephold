"use client";

import { ChevronRight, Footprints, Play, Plus } from "@/components/ui/icons";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { Button, IconButton } from "@/components/ui/Button";
import { ErrorState, Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { addDays, formatShort, WEEKDAY_LETTER, WEEKDAY_LONG, WEEKDAY_SHORT, weekdayOf, weekDates } from "@/lib/dates";
import { formatHours, formatKm, formatPace, formatRunTime, paceOf, plannedRunsFor, planName, weekRuns, type RunPlan } from "@/lib/run";
import { useTracker } from "@/lib/runTracker";
import { useStore } from "@/lib/store";
import { LogRunSheet } from "./LogRunSheet";
import { PlanRunSheet } from "./PlanRunSheet";

const SHOWN = 12;

/** Running: this week against its goal, what is planned, and every run so far. */
export function RunningScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const { status, data, today, reload } = useStore();
  const { run: live } = useTracker();
  const [logging, setLogging] = useState(params.has("log"));
  const [planning, setPlanning] = useState<{ plan: RunPlan | null } | null>(null);
  const [all, setAll] = useState(false);

  if (status === "error") {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Running" backHref="/" />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }
  if (status === "loading" || !data || !today) {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Running" backHref="/" />
        <div role="status" aria-label="Loading your runs" className="space-y-3">
          <Skeleton className="h-[220px] w-full !rounded-hero" />
          <Skeleton className="h-[72px] w-full !rounded-[22px]" />
          <Skeleton className="h-[72px] w-full !rounded-[22px]" />
        </div>
      </Screen>
    );
  }

  const week = weekRuns(data.runs, data.runPlans, today);
  const goalKm = data.profile.run_goal_km === null ? null : Number(data.profile.run_goal_km);
  const dates = weekDates(today);
  const maxDay = Math.max(...week.perDay, 1);
  const newest = [...data.runs].reverse();
  const shown = all ? newest : newest.slice(0, SHOWN);
  // What is planned from today to the end of next week, the nearest first.
  const ahead = Array.from({ length: 8 }, (_, i) => addDays(today, i)).flatMap((date) =>
    plannedRunsFor(data.runPlans, date)
      .filter(() => !(date === today && data.runs.some((r) => r.date === today)))
      .map((plan) => ({ date, plan })),
  );
  const next = ahead[0];

  return (
    <Screen tabbed={false} className="pb-[calc(var(--float-bottom)+104px)]">
      <SubHeader
        title="Running"
        backHref="/"
        trailing={
          <IconButton label="Log a run by hand" onClick={() => setLogging(true)}>
            <Plus className="size-[21px]" strokeWidth={1.9} aria-hidden="true" />
          </IconButton>
        }
      />

      <section
        className="material !rounded-hero px-[22px] pb-5 pt-6"
        aria-label={`This week: ${formatKm(week.distanceM, 1)} kilometres${goalKm ? ` of ${goalKm}` : ""}`}
      >
        <p className="eyebrow !text-accent">This week</p>
        <p className="pt-1">
          <span className="num hero-in text-[4.5rem] leading-[4.25rem]">{formatKm(week.distanceM, 1)}</span>
          <span className="text-body font-medium text-ink-2"> km{goalKm ? ` of ${goalKm}` : ""}</span>
        </p>
        {goalKm ? (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(week.distanceM / (goalKm * 1000), 1) * 100}%` }} />
          </div>
        ) : null}
        <div className="mt-5 grid grid-cols-7 items-end gap-2" aria-hidden="true">
          {dates.map((date, i) => {
            const m = week.perDay[i];
            const planned = plannedRunsFor(data.runPlans, date).length > 0;
            return (
              <div key={date} className="flex flex-col items-center gap-1.5">
                <div className="flex h-16 w-full items-end justify-center">
                  <span
                    className={`grow-up block w-full max-w-[26px] rounded-[7px] ${m > 0 ? "bg-accent" : planned && date >= today ? "border border-dashed border-accent/50" : "bg-white/10"}`}
                    style={{ height: m > 0 ? `${Math.max((m / maxDay) * 100, 12)}%` : planned && date >= today ? "34%" : 4 }}
                  />
                </div>
                <span className={`text-xs ${date === today ? "font-bold text-ink" : "text-ink-2"}`}>{WEEKDAY_LETTER[weekdayOf(date)]}</span>
              </div>
            );
          })}
        </div>
        <p className="pt-4 text-callout text-ink-2">
          {week.done} {week.done === 1 ? "run" : "runs"}
          {week.planned > 0 ? ` of ${week.planned} planned` : ""}
          {week.seconds > 0 ? ` · ${formatHours(week.seconds)}` : ""}
        </p>
      </section>

      <div className="flex items-center justify-between px-1 pt-2">
        <h2 className="text-headline font-semibold">{next ? "Next planned run" : "Your week"}</h2>
        <button type="button" onClick={() => setPlanning({ plan: null })} className="pressable -mr-1 min-h-11 px-1 text-callout font-semibold text-ink-2">
          Plan a run
        </button>
      </div>
      {data.runPlans.length === 0 ? (
        <button
          type="button"
          onClick={() => setPlanning({ plan: null })}
          className="pane pressable flex w-full items-center gap-3 !rounded-[22px] !px-3.5 !py-3.5 text-left"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-fill text-accent" aria-hidden="true">
            <Plus className="size-5" />
          </span>
          <span className="min-w-0 flex-1 text-callout text-ink-2">Give your runs a day and they show up on Home, next to your workouts.</span>
        </button>
      ) : (
        <ul className="space-y-2">
          {data.runPlans.map((plan) => {
            const upcoming = ahead.find((a) => a.plan.id === plan.id);
            return (
              <li key={plan.id}>
                <button
                  type="button"
                  onClick={() => setPlanning({ plan })}
                  aria-label={`${planName(plan)}. Change it`}
                  className="pane pressable flex w-full items-center gap-3 !rounded-[22px] !px-3.5 !py-3 text-left"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-fill text-accent" aria-hidden="true">
                    <Footprints className="size-5" strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-semibold leading-5">{planName(plan)}</span>
                    <span className="block truncate text-xs leading-4 text-ink-2">
                      {plan.weekdays.length === 0
                        ? "No days set"
                        : [...plan.weekdays]
                            .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
                            .map((d) => WEEKDAY_SHORT[d])
                            .join(", ")}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-ink-2">
                    {upcoming ? (upcoming.date === today ? "Today" : WEEKDAY_LONG[weekdayOf(upcoming.date)]) : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="px-1 pt-2 text-headline font-semibold">Runs</h2>
      {newest.length === 0 ? (
        <div className="pane flex flex-col items-center gap-3 !rounded-[22px] !py-7 text-center">
          <span className="round grid size-12 place-items-center rounded-full text-ink-2" aria-hidden="true">
            <Footprints className="size-5" strokeWidth={1.8} />
          </span>
          <span className="max-w-[16rem] text-callout text-ink-2">Your first run shows up here. Any run, tracked or logged by hand, counts the day.</span>
        </div>
      ) : (
        <ul className="space-y-2">
          {shown.map((run) => (
            <li key={run.id}>
              <Link
                href={`/running/summary?id=${run.id}`}
                aria-label={`${run.date === today ? "Today" : formatShort(run.date)}: ${formatKm(run.distance_m)} kilometres in ${formatRunTime(run.duration_s)}. Open it`}
                className="pane pressable flex w-full items-center gap-3 !rounded-[22px] !px-3.5 !py-3"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold leading-5">{run.name}</span>
                  <span className="block truncate text-xs leading-4 text-ink-2">
                    {run.date === today ? "Today" : formatShort(run.date)} · {formatRunTime(run.duration_s)} · {formatPace(paceOf(run.distance_m, run.duration_s))} /km
                  </span>
                </span>
                <span className="num shrink-0 text-[1.375rem] leading-6">
                  {formatKm(run.distance_m)}
                  <span className="text-xs font-medium text-ink-2"> km</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!all && newest.length > SHOWN ? (
        <Button variant="ghost" onClick={() => setAll(true)}>
          Show all {newest.length} runs
        </Button>
      ) : null}

      {live ? null : (
        <BottomBar>
          <Button variant="primary" className="flex-1" href={next?.date === today ? `/running/run?plan=${next.plan.id}` : "/running/run"}>
            <Play className="size-5 fill-current" aria-hidden="true" />
            {next?.date === today ? `Start ${planName(next.plan)}` : "Start a run"}
          </Button>
        </BottomBar>
      )}

      <LogRunSheet
        open={logging}
        onClose={() => {
          setLogging(false);
          if (params.has("log")) router.replace("/running");
        }}
        onSaved={(id) => router.push(`/running/summary?id=${id}&new=1`)}
      />
      <PlanRunSheet open={planning !== null} plan={planning?.plan ?? null} onClose={() => setPlanning(null)} />
    </Screen>
  );
}
