"use client";

import { Check, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { GoalsSheet, goalsSet } from "@/components/diet/MacroGoals";
import { HabitIcon } from "@/components/habits/HabitIcon";
import { scheduleLabel } from "@/components/habits/HabitRow";
import { Button } from "@/components/ui/Button";
import { ErrorState, PageHeader, Screen, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { formatShort, WEEKDAY_SHORT, weekDates, weekdayOf } from "@/lib/dates";
import { inHue } from "@/lib/habitLook";
import { scheduledFor } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import { formatBodyWeight } from "@/lib/weight";

/**
 * Plan: what the person is following. This week's workouts, the daily food targets and the
 * habits, each opened for editing with one tap. What has already happened is on Progress.
 */
export function PlanScreen() {
  const { status, data, today, unit, reload } = useStore();
  const [goals, setGoals] = useState(false);

  if (status === "error") {
    return (
      <Screen>
        <PageHeader title="Plan" />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }

  if (status === "loading" || !data || !today) {
    return (
      <Screen>
        <PageHeader title="Plan" />
        <div role="status" aria-label="Loading your plan" className="space-y-3">
          <Skeleton className="h-[420px] w-full !rounded-[24px]" />
          <Skeleton className="h-[170px] w-full !rounded-[24px]" />
          <Skeleton className="h-[200px] w-full !rounded-[24px]" />
        </div>
      </Screen>
    );
  }

  const { profile, workouts, moves, sessions, habits } = data;
  const week = weekDates(today);
  const active = habits.filter((h) => h.active);
  const whole = (n: number) => n.toLocaleString("en-GB");
  const goalKg = profile.goal_weight_kg === null ? null : Number(profile.goal_weight_kg);

  return (
    <Screen>
      <PageHeader title="Plan" />

      <section className="pane !p-1.5" style={inHue("train")} aria-label="Training this week">
        <Head title="Training this week" href="/training" link="Open" />
        {workouts.length === 0 ? (
          <div className="space-y-3 px-2.5 pb-2.5 pt-1">
            <p className="text-callout text-ink-2">
              No workouts yet. Answer five quick questions for a week of them, or make your own.
            </p>
            <div className="flex gap-2">
              <Button variant="primary" className="flex-1" href="/training/plan">
                Build me a plan
              </Button>
              <Button className="flex-1" href="/training/workout">
                Make my own
              </Button>
            </div>
          </div>
        ) : (
          <ul>
            {week.map((date) => {
              const planned = scheduledFor(workouts, moves, date);
              const done = sessions.some((s) => s.date === date && s.completed_at);
              const isToday = date === today;
              const day = (
                <span className={cn("w-10 shrink-0 text-callout font-semibold", isToday ? "text-ink" : "text-ink-2")}>
                  {isToday ? "Today" : WEEKDAY_SHORT[weekdayOf(date)]}
                </span>
              );
              if (planned.length === 0) {
                return (
                  <li key={date} className="flex min-h-11 items-center gap-3 px-2.5">
                    {day}
                    <span className="text-callout text-ink-3">Rest</span>
                  </li>
                );
              }
              return planned.map((w) => (
                <li key={`${date}:${w.id}`}>
                  <Link
                    href={`/training/workout?id=${w.id}`}
                    aria-label={`${isToday ? "Today" : WEEKDAY_SHORT[weekdayOf(date)]}: ${w.name}, ${w.exercises.length} exercises${done ? ", done" : ""}. Edit it`}
                    className="pressable flex min-h-[52px] items-center gap-3 rounded-[18px] px-2.5 active:bg-fill"
                  >
                    {day}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-semibold">{w.name}</span>
                      <span className="block truncate text-caption text-ink-2">
                        {w.exercises.length} exercise{w.exercises.length === 1 ? "" : "s"}
                      </span>
                    </span>
                    {done ? (
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-on-hue" aria-hidden="true">
                        <Check className="size-3.5" strokeWidth={3} />
                      </span>
                    ) : (
                      <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
                    )}
                  </Link>
                </li>
              ));
            })}
          </ul>
        )}
      </section>

      <section className="pane !p-1.5" style={inHue("food")} aria-label="Daily food targets">
        <Head title="Daily targets" onClick={() => setGoals(true)} link={goalsSet(profile) ? "Edit" : "Set"} />
        <button
          type="button"
          onClick={() => setGoals(true)}
          aria-label="Change your daily food targets"
          className="pressable block w-full rounded-[18px] px-2.5 pb-2.5 pt-1 text-left"
        >
          <p className="num flex items-baseline gap-1.5 text-[2.25rem] leading-10">
            {profile.calorie_target === null ? "Not set" : whole(profile.calorie_target)}
            {profile.calorie_target === null ? null : <span className="text-callout font-medium text-ink-2">kcal a day</span>}
          </p>
          <span className="mt-3 grid grid-cols-3 gap-2">
            <Target label="Protein" value={`${profile.protein_target_g}g`} />
            <Target label="Carbs" value={profile.carbs_target_g === null ? "–" : `${profile.carbs_target_g}g`} />
            <Target label="Fat" value={profile.fat_target_g === null ? "–" : `${profile.fat_target_g}g`} />
          </span>
        </button>
        {goalKg !== null ? (
          <Link
            href="/weight"
            className="pressable mx-1 mb-1 flex min-h-11 items-center justify-between gap-3 rounded-[14px] border-t border-line px-1.5 text-callout"
          >
            <span className="text-ink-2">Goal weight</span>
            <span className="flex items-center gap-1 font-semibold">
              {formatBodyWeight(goalKg, unit)}
              {profile.goal_date ? <span className="font-normal text-ink-2">by {formatShort(profile.goal_date)}</span> : null}
              <ChevronRight className="size-5 text-ink-3" aria-hidden="true" />
            </span>
          </Link>
        ) : null}
      </section>

      <section className="pane !p-1.5" style={inHue("habit")} aria-label="Habits">
        <Head title="Habits" href="/habits" link={active.length > 0 ? "Open" : "Add"} icon={active.length > 0 ? null : <Plus className="size-4" aria-hidden="true" />} />
        {active.length === 0 ? (
          <p className="px-2.5 pb-3 pt-1 text-callout text-ink-2">
            Steps, water, an early night. Each one is a single tap a day.
          </p>
        ) : (
          <ul>
            {active.map((h) => (
              <li key={h.id}>
                <Link
                  href="/habits"
                  className="pressable flex min-h-[52px] items-center gap-3 rounded-[18px] px-2.5 active:bg-fill"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-fill text-accent">
                    <HabitIcon name={h.name} className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-body font-semibold">{h.name}</span>
                  <span className="shrink-0 text-caption text-ink-2">
                    {h.target !== null ? `${h.target.toLocaleString("en-GB")}${h.unit ? ` ${h.unit}` : ""} · ` : ""}
                    {scheduleLabel(h)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <GoalsSheet open={goals} onClose={() => setGoals(false)} />
    </Screen>
  );
}

function Head({
  title,
  link,
  href,
  onClick,
  icon,
}: {
  title: string;
  link: string;
  href?: string;
  onClick?: () => void;
  icon?: ReactNode;
}) {
  const classes = "pressable flex min-h-11 items-center gap-1.5 rounded-full px-2.5 text-callout font-semibold text-ink-2";
  return (
    <div className="flex items-center justify-between gap-3 pl-2.5 pr-1 pt-1">
      <h2 className="eyebrow">{title}</h2>
      {href ? (
        <Link href={href} aria-label={`${title}: ${link}`} className={classes}>
          {icon}
          {link}
        </Link>
      ) : (
        <button type="button" onClick={onClick} aria-label={`${title}: ${link}`} className={classes}>
          {icon}
          {link}
        </button>
      )}
    </div>
  );
}

function Target({ label, value }: { label: string; value: string }) {
  return (
    <span className="block rounded-[14px] bg-fill px-3 py-2">
      <span className="num block text-[1.125rem] leading-6">{value}</span>
      <span className="block text-caption text-ink-2">{label}</span>
    </span>
  );
}
