"use client";

import { Reorder, useDragControls } from "framer-motion";
import {
  ArrowUpDown,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronRight,
  Dumbbell,
  GripVertical,
  Play,
  Plus,
  SlidersHorizontal,
  Trophy,
} from "@/components/ui/icons";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Button, IconButton, Spinner } from "@/components/ui/Button";
import { EmptyState, ErrorState, Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { formatShort, formatWeekdays, weekDates } from "@/lib/dates";
import type { Workout } from "@/lib/day";
import { haptic } from "@/lib/haptics";
import { plannedDays } from "@/lib/plan";
import { recentBests, recordEvents } from "@/lib/progress";
import { scheduledFor } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import { fromKg } from "@/lib/units";
import { MoveSheet } from "./MoveSheet";
import { DayCard, WeekProgress, WeekStrip, type LastTime } from "./WeekPlan";

/** How many finished workouts are listed at the foot of the page. */
const RECENT = 3;
/** How far back the page reads. Trends and personal bests are worked out from these. */
const HISTORY = 300;

type Finished = {
  id: string;
  workout_id: string | null;
  workout_name: string;
  date: string;
  set_logs: LastTime["sets"];
};

/** The latest finished workout of each kind, which is what "last time" means. Expects newest first. */
function latestOfEach(finished: Finished[]) {
  const lastTimes = new Map<string, LastTime>();
  for (const s of finished) {
    if (s.workout_id && !lastTimes.has(s.workout_id)) lastTimes.set(s.workout_id, { date: s.date, sets: s.set_logs });
  }
  return lastTimes;
}

export function TrainingScreen() {
  const router = useRouter();
  // Opened from Profile, it goes back there.
  const backHref = useSearchParams().get("from") === "profile" ? "/settings" : "/";
  const {
    status,
    data,
    example,
    day,
    today,
    unit,
    supabase,
    reload,
    startSession,
    moveWorkout,
    reorderWorkouts,
    exerciseInfo,
    volumeOf,
  } = useStore();
  const [starting, setStarting] = useState<string | null>(null);
  // The screen is kept, hidden, while the session is open, and its state with it. Left set,
  // this would still be spinning on the way back, and a discarded workout couldn't be restarted.
  useEffect(() => () => setStarting(null), []);
  const [reordering, setReordering] = useState(false);
  const [managing, setManaging] = useState(false);
  const [moving, setMoving] = useState<Workout | null>(null);
  // The day picked in the week strip. Null follows today, so midnight rolls it over.
  const [picked, setPicked] = useState<string | null>(null);
  const [fetched, setFetched] = useState<Finished[]>([]);
  const userId = data?.userId;

  const fetchHistory = useCallback(async () => {
    const res = await supabase
      .from("workout_sessions")
      .select("id, workout_id, workout_name, date, completed_at, set_logs(exercise_name, reps, weight_kg)")
      .not("completed_at", "is", null)
      .order("date", { ascending: false })
      .order("completed_at", { ascending: false })
      .limit(HISTORY);
    return res.data ?? [];
  }, [supabase]);
  // The tutorial's example history never reaches the database, so it is read from the store.
  const history: Finished[] = example ? example.sessions : fetched;
  const { lastTimes, trends, records } = useMemo(
    () => ({
      lastTimes: latestOfEach(history),
      trends: recentBests(history),
      records: recordEvents(history, exerciseInfo),
    }),
    [history, exerciseInfo],
  );

  // Refetched when a workout is finished or discarded, so both stay current.
  const finished = data?.sessions.filter((s) => s.completed_at).length ?? 0;
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void fetchHistory().then((next) => {
      if (live) setFetched(next);
    });
    return () => {
      live = false;
    };
  }, [userId, finished, fetchHistory]);

  if (status === "error") {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Training" backHref={backHref} />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }

  if (status === "loading" || !data || !day || !today) {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Training" backHref={backHref} />
        <div role="status" aria-label="Loading workouts" className="space-y-3">
          <Skeleton className="mt-2.5 h-14 w-full" />
          <Skeleton className="mx-auto mt-6 h-[100px] w-3/5" />
          <Skeleton className="h-[58px] w-full !rounded-full" />
          <Skeleton className="h-[300px] w-full !rounded-hero" />
        </div>
      </Screen>
    );
  }

  const workouts = data.workouts;
  const recent = history.slice(0, RECENT);
  const bestsOn = (session: Finished) => {
    const names = new Set(session.set_logs.map((l) => l.exercise_name));
    return records.filter((r) => r.date === session.date && names.has(r.name)).length;
  };
  const thisWeek = weekDates(today);
  const weekSessions = history.filter((s) => thisWeek.includes(s.date));
  const week = {
    done: data.sessions.filter((s) => s.completed_at && thisWeek.includes(s.date)).length,
    planned: plannedDays(workouts, data.moves, today),
    volumeKg: weekSessions.reduce((sum, s) => sum + volumeOf(s.set_logs, s.date), 0),
    sets: weekSessions.reduce((n, s) => n + s.set_logs.length, 0),
    bests: records.filter((r) => thisWeek.includes(r.date)).length,
  };
  const isTimed = (name: string) => exerciseInfo(name)?.timed ?? false;
  const date = picked ?? today;

  async function start(workout: Workout, planned?: string) {
    haptic("medium");
    // Done early, it comes off the day it was planned for.
    if (planned && !scheduledFor(workouts, data!.moves, today!).some((w) => w.id === workout.id)) {
      moveWorkout(workout.id, planned, today);
    }
    setStarting(workout.id);
    const id = await startSession(workout);
    if (id) router.push(`/training/session?id=${id}`);
    else setStarting(null);
  }

  return (
    <Screen tabbed={false} className="pb-[calc(var(--float-bottom)+104px)]">
      <SubHeader
        title="Training"
        backHref={backHref}
        trailing={
          reordering ? (
            <Button size="sm" variant="primary" onClick={() => setReordering(false)}>
              Done
            </Button>
          ) : (
            <IconButton label="Training progress" href="/progress?open=gym&from=training">
              <ChartNoAxesColumn className="size-5" aria-hidden="true" />
            </IconButton>
          )
        }
      />

      {workouts.length === 0 ? (
        <div data-tour="training-empty">
          <EmptyState
            icon={<Dumbbell className="size-6" aria-hidden="true" />}
            title="Set up your training"
            body="Answer five quick questions and get a week of workouts, or build one yourself from the exercise list."
            action={
              <div className="flex flex-col gap-2">
                <Button variant="primary" href="/training/plan">
                  Build me a plan
                </Button>
                <Button href="/training/workout">Make my own</Button>
              </div>
            }
          />
        </div>
      ) : reordering ? (
        <>
          <p className="px-1 text-callout text-ink-2">Drag the handles to set the order.</p>
          <Reorder.Group
            axis="y"
            values={workouts.map((w) => w.id)}
            onReorder={(ids) => reorderWorkouts(ids as string[])}
            className="space-y-2.5"
          >
            {workouts.map((w) => (
              <ReorderRow key={w.id} workout={w} />
            ))}
          </Reorder.Group>
        </>
      ) : (
        <>
          <div data-tour="week">
            <WeekStrip
              workouts={workouts}
              moves={data.moves}
              sessions={data.sessions}
              today={today}
              selected={date}
              onSelect={(next) => setPicked(next === today ? null : next)}
            />
          </div>
          <div data-tour="workout-day">
            <DayCard
              date={date}
              workouts={workouts}
              moves={data.moves}
              sessions={data.sessions}
              today={today}
              lastTimes={lastTimes}
              trends={trends}
              unit={unit}
              isTimed={isTimed}
              starting={starting}
              onStart={start}
              onMove={setMoving}
              onPutBack={(workout, from) => moveWorkout(workout.id, from, from)}
            />
          </div>

          <WeekProgress {...week} unit={unit} />

          <section className="pane !p-1.5" aria-label="Your workouts">
            <ListHead
              title="Your workouts"
              link="Manage"
              icon={<SlidersHorizontal className="size-4" aria-hidden="true" />}
              onClick={() => setManaging(true)}
            />
            <ul>
              {workouts.map((w) => {
                const session = data.sessions.find((s) => s.date === today && s.workout_id === w.id);
                const action = session?.completed_at ? "View" : session ? "Continue" : "Start";
                return (
                  <li key={w.id} className="flex items-center gap-1.5">
                    <Link
                      href={`/training/workout?id=${w.id}`}
                      className="pressable flex min-h-[60px] min-w-0 flex-1 flex-col justify-center rounded-[18px] px-3.5 py-2 active:bg-fill"
                      aria-label={`Edit ${w.name}`}
                    >
                      <span className="truncate text-body font-semibold">{w.name}</span>
                      <span className="truncate text-callout text-ink-2">
                        {w.weekdays.length > 0 ? formatWeekdays(w.weekdays) : "No days set"} · {w.exercises.length}{" "}
                        {w.exercises.length === 1 ? "exercise" : "exercises"}
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => (session ? router.push(`/training/session?id=${session.id}`) : void start(w))}
                      disabled={w.exercises.length === 0 || starting !== null}
                      aria-label={`${action} ${w.name}`}
                      className="round pressable mr-1.5 grid size-11 shrink-0 place-items-center rounded-full text-ink disabled:opacity-40"
                    >
                      {starting === w.id ? (
                        <Spinner />
                      ) : action === "View" ? (
                        <ChevronRight className="size-5" aria-hidden="true" />
                      ) : (
                        <Play className="size-4 fill-current" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {recent.length > 0 ? (
            <section className="pane !p-1.5" aria-label="Recent workouts">
              <ListHead title="Recent" href="/training/history" link="All history" />
              <ul>
                {recent.map((r) => {
                  const bests = bestsOn(r);
                  const volume = Math.round(fromKg(volumeOf(r.set_logs, r.date), unit));
                  return (
                    <li key={r.id}>
                      <Link
                        href={`/training/session?id=${r.id}`}
                        className="pressable flex min-h-[60px] items-center gap-2.5 rounded-[18px] px-3.5 py-2 active:bg-fill"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body font-semibold">{r.workout_name}</span>
                          <span className="num block truncate text-callout text-ink-2">{formatShort(r.date)}</span>
                        </span>
                        {bests > 0 ? (
                          <span className="flex h-6 shrink-0 items-center gap-1 rounded-full bg-accent-dim px-2 text-caption font-semibold text-[#ffc7b6]">
                            <Trophy className="size-3.5" aria-hidden="true" />
                            {bests} {bests === 1 ? "best" : "bests"}
                          </span>
                        ) : null}
                        {volume > 0 ? (
                          <span className="num shrink-0 text-headline">
                            {volume.toLocaleString("en-GB")} <span className="text-caption text-ink-2">{unit}</span>
                          </span>
                        ) : null}
                        <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <MoveSheet workout={moving} date={date} onClose={() => setMoving(null)} />

      <Sheet open={managing} onClose={() => setManaging(false)} title="Manage plan">
        <ul className="-mx-2 -mt-1">
          <ManageRow
            href="/training/workout"
            icon={<Plus className="size-5" aria-hidden="true" />}
            title="New workout"
            body="Build one yourself from the exercise list."
          />
          {workouts.length > 1 ? (
            <ManageRow
              onClick={() => {
                setManaging(false);
                setReordering(true);
              }}
              icon={<ArrowUpDown className="size-5" aria-hidden="true" />}
              title="Reorder workouts"
              body="Set the order they are listed in."
            />
          ) : null}
          <ManageRow
            href="/training/plan"
            icon={<CalendarDays className="size-5" aria-hidden="true" />}
            title="Build a new plan"
            body="A week of workouts from your goal, kit and days."
          />
        </ul>
      </Sheet>
    </Screen>
  );
}

/** A list card's title with one action on the right: a link, or a button. */
function ListHead({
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
  const classes =
    "pressable flex min-h-11 items-center gap-1.5 rounded-full px-2.5 text-callout font-semibold text-ink-2";
  return (
    <div className="flex items-center justify-between gap-3 pl-3.5 pr-1 pt-1.5">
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

function ManageRow({
  href,
  onClick,
  icon,
  title,
  body,
}: {
  href?: string;
  onClick?: () => void;
  icon: ReactNode;
  title: string;
  body: string;
}) {
  const classes =
    "pressable flex min-h-[64px] w-full items-center gap-3 rounded-tile px-2 py-2 text-left active:bg-fill";
  const inner = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-fill text-ink-2">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold">{title}</span>
        <span className="block text-caption text-ink-2">{body}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className={classes}>
          {inner}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={classes}>
          {inner}
        </button>
      )}
    </li>
  );
}

function ReorderRow({ workout }: { workout: Workout }) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={workout.id}
      dragListener={false}
      dragControls={controls}
      className="material flex min-h-[68px] items-center gap-2 py-2 pl-2 pr-4"
      whileDrag={{ scale: 1.02, boxShadow: "0 14px 32px rgb(0 0 0 / 0.55)" }}
    >
      <span
        role="img"
        aria-label={`Reorder ${workout.name}`}
        onPointerDown={(e) => {
          haptic("selection");
          controls.start(e);
        }}
        className="grid size-12 shrink-0 cursor-grab touch-none place-items-center text-ink-3 active:cursor-grabbing"
      >
        <GripVertical className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-headline font-semibold">{workout.name}</p>
        <p className="truncate text-callout text-ink-2">{formatWeekdays(workout.weekdays)}</p>
      </div>
    </Reorder.Item>
  );
}
