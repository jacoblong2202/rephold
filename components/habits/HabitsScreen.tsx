"use client";

import { Reorder } from "framer-motion";
import { ChartNoAxesColumn, Check, ListChecks, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { RollingNumber } from "@/components/ui/motion";
import { EmptyState, ErrorState, PageHeader, Screen, SectionLabel, Skeleton } from "@/components/ui/primitives";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import { WEEKDAY_LETTER, WEEKDAY_LONG, weekdayOf } from "@/lib/dates";
import type { Habit } from "@/lib/day";
import { amountOn, tickedByHabit, weekSummary } from "@/lib/habits";
import { inHue, tint } from "@/lib/habitLook";
import { haptic } from "@/lib/haptics";
import { useStore } from "@/lib/store";
import { HabitDetail } from "./HabitDetail";
import { HabitForm, type Editing } from "./HabitForm";
import { PausedRow, ReorderRow, TrackerRow, type Swipe } from "./HabitRow";

const NONE = new Set<string>();

export function HabitsScreen() {
  const { status, data, day, today, reload, reorderHabits, updateHabit, deleteHabit } = useStore();
  // The one row slid aside to show Delete, and the habit whose deletion is being confirmed.
  const [swiped, setSwiped] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Habit | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [arranging, setArranging] = useState(false);

  if (status === "error") {
    return (
      <Screen>
        <PageHeader title="Habits" />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }

  if (status === "loading" || !data || !today) {
    return (
      <Screen>
        <PageHeader title="Habits" />
        <div role="status" aria-label="Loading habits" className="space-y-3">
          <Skeleton className="mx-auto mt-1 size-[136px] !rounded-full" />
          <Skeleton className="mt-5 h-14 w-full" />
          <Skeleton className="h-[310px] w-full !rounded-hero" />
        </div>
      </Screen>
    );
  }

  const ticked = tickedByHabit(data.habits, data.habitLogs);
  const active = data.habits.filter((h) => h.active);
  const paused = data.habits.filter((h) => !h.active);
  const detail = data.habits.find((h) => h.id === detailId) ?? null;
  const swipeFor = (habit: Habit): Swipe => ({
    shown: swiped === habit.id,
    onShown: (shown) => setSwiped((id) => (shown ? habit.id : id === habit.id ? null : id)),
    onDelete: () => setDeleting(habit),
  });

  const header = (
    <>
      {data.habits.length > 0 ? (
        arranging ? (
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              haptic("selection");
              setArranging(false);
            }}
          >
            Done
          </Button>
        ) : (
          <IconButton
            label="Edit habits"
            onClick={() => {
              haptic("selection");
              setArranging(true);
            }}
          >
            <Pencil className="size-[19px]" strokeWidth={1.9} aria-hidden="true" />
          </IconButton>
        )
      ) : null}
      <IconButton label="Add a habit" onClick={() => setEditing({ mode: "new" })}>
        <Plus className="size-[21px]" strokeWidth={1.9} aria-hidden="true" />
      </IconButton>
      <IconButton label="Habits progress" href="/progress?open=habits&from=habits">
        <ChartNoAxesColumn className="size-[21px]" strokeWidth={1.9} aria-hidden="true" />
      </IconButton>
    </>
  );

  return (
    <Screen>
      <PageHeader title="Habits" trailing={header} />
      <div className="contents" style={inHue("habit")}>

      {data.habits.length === 0 ? (
        <div data-tour="habit-list">
          <EmptyState
            icon={<ListChecks className="size-6" aria-hidden="true" />}
            title="Add your first habit"
            body="Anything you do on a regular day: steps, stretching, taking your creatine. Each one is a single tick, and its history builds up here."
            action={
              <Button variant="primary" onClick={() => setEditing({ mode: "new" })}>
                Add a habit
              </Button>
            }
          />
        </div>
      ) : arranging ? (
        <>
          <Reorder.Group
            axis="y"
            values={data.habits.map((h) => h.id)}
            onReorder={(ids) => reorderHabits(ids as string[])}
            className="material p-1.5"
          >
            {data.habits.map((habit) => (
              <ReorderRow key={habit.id} habit={habit} onEdit={() => setEditing({ mode: "edit", habit })} />
            ))}
          </Reorder.Group>
          <p className="px-1 pt-1 text-caption text-ink-3">
            Drag the handle to reorder. Tap a row to edit. Today follows the same order.
          </p>
        </>
      ) : (
        <>
          <WeekCard
            habits={data.habits}
            ticked={ticked}
            today={today}
            due={day?.activeHabits.length ?? 0}
            done={day?.habitsDone ?? 0}
          />

          {active.length > 0 ? (
            <ul
              data-tour="habit-list"
              className="material tint mt-3 !rounded-hero px-1.5 py-1.5"
              style={tint("habit")}
              aria-label="Your habits"
            >
              {active.map((habit) => (
                <TrackerRow
                  key={habit.id}
                  habit={habit}
                  ticked={ticked.get(habit.id) ?? NONE}
                  amount={amountOn(habit, data.habitLogs, today)}
                  today={today}
                  onOpen={() => setDetailId(habit.id)}
                  swipe={swipeFor(habit)}
                />
              ))}
            </ul>
          ) : null}

          {paused.length > 0 ? (
            <div className="space-y-3">
              <SectionLabel>Paused</SectionLabel>
              <ul className="material p-1.5">
                {paused.map((habit) => (
                  <PausedRow
                    key={habit.id}
                    habit={habit}
                    onOpen={() => setDetailId(habit.id)}
                    swipe={swipeFor(habit)}
                  />
                ))}
              </ul>
            </div>
          ) : null}

          <p className="px-1 text-caption text-ink-3">Swipe left on a habit to delete it.</p>
        </>
      )}
      </div>

      {/* Sheets sit outside the cards: a material surface would trap their fixed layer. */}
      <Sheet open={detail !== null} onClose={() => setDetailId(null)} title={detail?.name ?? ""}>
        {detail ? (
          <HabitDetail
            key={detail.id}
            habit={detail}
            onEdit={() => {
              setDetailId(null);
              setEditing({ mode: "edit", habit: detail });
            }}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={deleting ? `Delete ${deleting.name}?` : "Delete habit?"}
      >
        {deleting ? (
          <div className="space-y-5">
            <p className="text-body text-ink-2">
              This will delete any past habit data: every tick, its streak and its history. It can&apos;t be undone.
            </p>
            <div className="space-y-2">
              <Button
                variant="danger"
                size="lg"
                className="w-full"
                onClick={() => {
                  haptic("warning");
                  void deleteHabit(deleting.id);
                  setSwiped(null);
                  setDeleting(null);
                }}
              >
                Delete habit and its data
              </Button>
              {deleting.active ? (
                <Button
                  className="w-full"
                  onClick={() => {
                    haptic("selection");
                    void updateHabit(deleting.id, { active: false });
                    setSwiped(null);
                    setDeleting(null);
                  }}
                >
                  Pause it and keep the data
                </Button>
              ) : null}
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setSwiped(null);
                  setDeleting(null);
                }}
              >
                Keep it
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.mode === "edit" ? "Edit habit" : "Add a habit"}
      >
        {editing ? (
          <HabitForm
            key={editing.mode === "edit" ? editing.habit.id : "new"}
            editing={editing}
            onClose={() => setEditing(null)}
            existing={data.habits}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}

/**
 * Today as one ring cut into a piece for each habit due, with the count inside it, and the
 * week so far as seven small rings under it.
 */
function WeekCard({
  habits,
  ticked,
  today,
  due,
  done,
}: {
  habits: Habit[];
  ticked: Map<string, Set<string>>;
  today: string;
  /** How many habits are due today, and how many of them are done. */
  due: number;
  done: number;
}) {
  const week = weekSummary(habits, ticked, today);
  const each = due > 0 ? 360 / due : 360;
  const gap = due > 1 ? Math.min(12, each * 0.3) : 0;
  return (
    <section aria-label="Today and this week" className="pt-1">
      <div className="relative mx-auto size-[136px]">
        <svg viewBox="0 0 196 196" className="absolute inset-0 size-full" style={{ rotate: `${-90 + gap / 2}deg` }} aria-hidden="true">
          {Array.from({ length: Math.max(due, 1) }, (_, i) => (
            <circle
              key={i}
              cx="98"
              cy="98"
              r="91"
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="12"
              strokeLinecap="round"
              pathLength={360}
              strokeDasharray={`${each - gap} ${360 - each + gap}`}
              strokeDashoffset={-each * i}
              className="fade-in transition-[stroke-opacity] duration-500 ease-out-quint"
              style={{ strokeOpacity: i < done ? 1 : 0.14, animationDelay: `${i * 60}ms` }}
            />
          ))}
        </svg>
        <p
          className="absolute inset-0 flex items-center justify-center"
          role="img"
          aria-label={due > 0 ? `${done} of ${due} habits done today` : "Nothing due today"}
        >
          <span className="num text-[3.5rem] leading-[3.5rem]" aria-hidden="true">
            <RollingNumber value={done} />
            <span className="text-[1.375rem] font-medium text-[#a9bfb9]"> / {due}</span>
          </span>
        </p>
      </div>

      <ol className="flex justify-between px-0.5 pt-[26px]">
        {week.days.map((d, i) => {
          const dow = weekdayOf(d.date);
          const counted = !d.ahead && d.due > 0;
          const full = counted && d.done >= d.due;
          return (
            <li
              key={d.date}
              className="fade-in flex w-10 flex-col items-center gap-2"
              style={{ animationDelay: `${i * 35}ms` }}
              aria-label={
                counted
                  ? `${WEEKDAY_LONG[dow]}: ${d.done} of ${d.due}`
                  : `${WEEKDAY_LONG[dow]}: ${d.ahead ? "still to come" : "nothing due"}`
              }
            >
              <span
                aria-hidden="true"
                className={cn("text-caption font-semibold leading-4", d.today ? "text-white" : "text-[#94969e]")}
              >
                {WEEKDAY_LETTER[dow]}
              </span>
              {counted ? (
                <ProgressRing value={d.done / d.due} size={28} stroke={3} track="rgb(255 255 255 / 0.16)">
                  {full ? <Check className="pop-in size-3 text-accent" strokeWidth={4} aria-hidden="true" /> : null}
                </ProgressRing>
              ) : (
                <span className="size-7 rounded-full border-[3px] border-white/[0.07]" aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
