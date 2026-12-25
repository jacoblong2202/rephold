"use client";

import { RollingNumber } from "@/components/ui/motion";
import { Camera, Check, ChevronRight, Minus, Play, Plus, Snowflake } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Bar } from "@/components/diet/MacroGoals";
import { Button, IconButton, Spinner } from "@/components/ui/Button";
import { FlameMark } from "@/components/ui/FlameMark";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { cn } from "@/lib/cn";
import { WEEKDAY_LONG, weekdayOf } from "@/lib/dates";
import { DAY_COUNTS_AT, dayPercent } from "@/lib/day";
import { canScanLive } from "@/lib/food";
import { haptic } from "@/lib/haptics";
import { handOffScan } from "@/lib/scanHandoff";
import type { Row } from "@/lib/database.types";
import type { DayInfo, Habit } from "@/lib/day";
import { useStore } from "@/lib/store";
import { inHue, type Hue } from "@/lib/habitLook";
import { formatAmount, isCounted } from "@/lib/habits";
import { countLabel } from "@/components/habits/Counter";
import { HabitIcon } from "@/components/habits/HabitIcon";

const TIME_LABEL: Record<string, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
  anytime: "Any time",
};
export const timeLabel = (t: string) => TIME_LABEL[t] ?? "Any time";

// ──────────────────────────────────────────────────────── the top pair ──

/**
 * One of the two cards under the week. Every card on Today is laid out the same way: a small
 * label top left, one control top right, the value under them and a quiet line under that.
 * The whole card is a link; the control, when it is a button, is pressed on its own.
 */
export function TopCard({
  href,
  aria,
  label,
  control,
  value,
  note,
  hue = "signal",
  tour,
}: {
  href: string;
  aria: string;
  label: string;
  control?: ReactNode;
  value: ReactNode;
  note: string;
  hue?: Hue;
  tour?: string;
}) {
  return (
    <section
      className="pane relative min-w-0 transition-transform duration-300 ease-out-quint has-[>a:active]:scale-[0.975]"
      style={inHue(hue)}
      data-tour={tour}
    >
      <Link href={href} aria-label={aria} className="absolute inset-0 rounded-[24px]" />
      <div className="pointer-events-none relative">
        <div className="flex h-11 items-start justify-between gap-2">
          <p className="eyebrow truncate">{label}</p>
          {control}
        </div>
        <p className="truncate text-[1.375rem] font-bold leading-7 tracking-[-0.02em]">{value}</p>
        <p className="truncate text-caption leading-[18px] text-ink-2">{note}</p>
      </div>
    </section>
  );
}

/** How far today has got, as a ring and a number, and whether it counts yet. Opens the week. */
export function DayCard({ day, streak }: { day: DayInfo; streak: number }) {
  const pct = dayPercent(day.progress);
  const counts = `Counts at ${DAY_COUNTS_AT * 100}%`;
  // The streak lives here: its flame in the ring, its length under the number.
  const note =
    streak > 0
      ? `${streak} day streak`
      : day.full
        ? "Today done"
        : day.complete
          ? "Today counts"
          : day.firstDay
            ? "One thing counts"
            : counts;
  // The number gives a small kick each time it goes up, not when the page opens.
  const [was, setWas] = useState(pct);
  const [ups, setUps] = useState(0);
  if (was !== pct) {
    setWas(pct);
    if (pct > was) setUps((n) => n + 1);
  }
  return (
    <TopCard
      href="/progress?range=week"
      aria={`${pct}% of today done. ${
        day.complete ? "Today counts towards your streak" : day.firstDay ? "Log one thing and today counts" : `It ${counts.toLowerCase()}`
      }. ${streak > 0 ? `${streak} day streak. ` : ""}Open your progress`}
      label="Today"
      hue="day"
      tour="day"
      control={
        <ProgressRing value={day.progress} size={44} stroke={4} track="rgb(245 245 242 / 0.2)">
          <span key={`${streak}:${day.complete}`} className="pop-in grid text-ink-3">
            <FlameMark size={20} lit={streak > 0 || day.complete} />
          </span>
        </ProgressRing>
      }
      value={
        <>
          <span key={ups} className={cn("num text-[1.75rem] font-semibold tracking-[-0.01em]", ups > 0 && "bump")}>
            <RollingNumber value={pct} />
          </span>
          <span className="text-caption font-normal tracking-normal text-ink-2"> % done</span>
        </>
      }
      note={note}
    />
  );
}

/**
 * Today's workout, beside the day. The card opens the week, where a workout can be moved or
 * skipped; the round button starts it, carries on, or shows that it was done.
 */
export function SessionCard({ day, hasWorkouts }: { day: DayInfo; hasWorkouts: boolean }) {
  const router = useRouter();
  const { startSession } = useStore();
  const [starting, setStarting] = useState(false);

  if (!hasWorkouts) {
    return (
      <TopCard
        href="/training/workout"
        aria="No workouts yet. Add one"
        label="Workout"
        value="Add one"
        note="No workouts yet"
        tour="workout"
        control={
          <span className="round grid size-11 shrink-0 place-items-center rounded-full" aria-hidden="true">
            <Plus className="size-5" strokeWidth={1.8} />
          </span>
        }
      />
    );
  }

  if (day.restDay) {
    return (
      <TopCard
        href="/training"
        aria="Rest day. See your week"
        label="Workout"
        value="Rest day"
        note="See your week"
        tour="workout"
      />
    );
  }

  const workout = day.scheduled.find((w) => w.id === day.session?.workout_id) ?? day.scheduled[0];
  const inProgress = Boolean(day.session && !day.session.completed_at);
  const size = `${workout.exercises.length} exercise${workout.exercises.length === 1 ? "" : "s"}`;

  async function start() {
    haptic("medium");
    setStarting(true);
    const id = await startSession(workout);
    if (id) router.push(`/training/session?id=${id}`);
    else setStarting(false);
  }

  if (day.trained) {
    const name = day.session?.workout_name ?? workout.name;
    return (
      <TopCard
        href={day.session ? `/training/session?id=${day.session.id}` : "/training"}
        aria={`${name}, done today. View it`}
        label="Workout"
        value={name}
        note="Done today"
        tour="workout"
        control={
          <span className="pop-in grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-hue" aria-hidden="true">
            <Check className="size-5" strokeWidth={2.6} />
          </span>
        }
      />
    );
  }

  return (
    <TopCard
      href="/training"
      aria={`${workout.name}${inProgress ? ", in progress" : ""}. Open your week to move or skip it`}
      label={inProgress ? "In progress" : "Workout"}
      value={workout.name}
      note={size}
      tour="workout"
      control={
        <button
          type="button"
          onClick={start}
          disabled={starting}
          aria-label={`${inProgress ? "Continue" : "Start"} ${workout.name}`}
          className="pressable pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-hue"
        >
          {starting ? <Spinner /> : <Play className="ml-0.5 size-5 fill-current" aria-hidden="true" />}
        </button>
      }
    />
  );
}

// ─────────────────────────────────────────────────────────── nutrition ──

/** The day's food: calories large, protein under them, and the camera. */
export function NutritionCard({ day, profile }: { day: DayInfo; profile: Row<"profiles"> }) {
  const router = useRouter();
  const cameraRef = useRef<HTMLInputElement>(null);
  const goal = profile.calorie_target;
  const whole = (n: number) => n.toLocaleString("en-GB");

  // The Diet page does the scan. With no live camera to open there, the phone's own
  // camera takes the photo here, while this is still the tap that asked for it.
  const scan = () => {
    haptic("medium");
    if (canScanLive()) {
      handOffScan({ kind: "live" });
      router.push("/diet");
    } else {
      cameraRef.current?.click();
    }
  };

  const eaten = day.calories > 0;
  const left = goal === null ? null : goal - day.calories;

  return (
    <section className="pane" style={inHue("signal")} aria-label="Food" data-tour="food">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="eyebrow">Calories</h2>
        {eaten && left !== null ? (
          <p className="text-caption leading-[18px] text-ink-2">
            {left >= 0 ? `${whole(left)} kcal left` : `${whole(-left)} kcal over`}
          </p>
        ) : null}
      </div>
      {/* Before the first meal the number is the day's plan, not a nought. */}
      <p className="flex items-baseline gap-1.5 pt-2">
        <RollingNumber
          value={eaten ? day.calories : (goal ?? 0)}
          className="num hero-in block text-[3rem] leading-[3rem]"
        />
        <span className="truncate text-caption leading-[18px] text-ink-2">
          {goal === null ? "kcal today" : eaten ? `of ${whole(goal)} kcal` : "kcal to eat today"}
        </span>
      </p>
      {goal !== null ? (
        <div className="pt-3">
          <Bar label="Calories" total={day.calories} goal={goal} height="h-1.5" />
        </div>
      ) : null}
      <div className="flex items-center gap-3 pt-3">
        <span className="eyebrow">Protein</span>
        <div className="flex-1">
          <Bar label="Protein" total={day.proteinTotal} goal={day.proteinTarget} tone="bg-day" height="h-1.5" />
        </div>
        <span className="text-caption leading-[18px] text-ink-2">
          <span className="text-body font-semibold leading-5 text-ink">
            <RollingNumber value={day.proteinTotal} />
          </span>{" "}
          / {whole(day.proteinTarget)} g
        </span>
      </div>
      <div className="flex gap-2 pt-4">
        <Button variant="primary" size="md" className="flex-1 !px-4 !shadow-none" onClick={scan}>
          <Camera className="size-5" strokeWidth={1.8} aria-hidden="true" />
          Scan food
        </Button>
        <IconButton label="Log food" href="/diet" className="!size-[52px]">
          <Plus className="size-5" strokeWidth={1.8} aria-hidden="true" />
        </IconButton>
      </div>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          handOffScan({ kind: "file", file });
          router.push("/diet");
        }}
      />
    </section>
  );
}

// ──────────────────────────────────────────────────── non-negotiables ──

/**
 * Today's non-negotiables in a card, four across. A ring runs round each: all the way for a
 * tick, bit by bit for a count, and a done one fills with colour and shows a tick.
 */
export function HabitTiles({
  habits,
  ticked,
  amounts,
  done,
}: {
  habits: Habit[];
  ticked: Set<string>;
  /** What is logged so far for each counted habit. */
  amounts: Map<string, number>;
  done: number;
}) {
  return (
    <section
      aria-label={`Non-negotiables, ${done} of ${habits.length} done`}
      data-tour="habits"
      className="pane"
      style={inHue("signal")}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="eyebrow">Non-negotiables</h2>
        <p
          key={done}
          className={cn(
            "text-caption leading-[18px]",
            done === habits.length ? "bump font-semibold text-accent" : "step-in text-ink-2",
          )}
          aria-hidden="true"
        >
          {done === habits.length ? "All done" : `${done} of ${habits.length} done`}
        </p>
      </div>
      <ul className="grid grid-cols-4 gap-y-3 pt-3">
        {habits.map((h, i) => (
          <li key={h.id} className="pop-in min-w-0" style={{ animationDelay: `${120 + i * 45}ms` }}>
            <HabitCircle habit={h} checked={ticked.has(h.id)} amount={amounts.get(h.id) ?? 0} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function HabitCircle({ habit, checked, amount }: { habit: Habit; checked: boolean; amount: number }) {
  const { toggleHabit, setHabitAmount } = useStore();
  const counted = isCounted(habit) ? habit : null;
  const step = counted ? (counted.step ?? counted.target) : 0;
  const each = `${formatAmount(step)}${habit.unit ? ` ${habit.unit}` : ""}`;
  const share = checked ? 1 : counted ? Math.min(amount / counted.target, 1) : 0;
  const note = counted ? countLabel(counted, amount) : (habit.dose ?? timeLabel(habit.time_of_day));
  // A count under way shows how far it has got in place of the name.
  const caption =
    counted && amount > 0 && !checked ? `${formatAmount(amount)}${habit.unit ? ` ${habit.unit}` : ""}` : habit.name;
  // Counts the times it was done by hand while on screen, so the sparks answer a tap and not a page load.
  const [was, setWas] = useState(checked);
  const [bursts, setBursts] = useState(0);
  if (was !== checked) {
    setWas(checked);
    if (checked) setBursts((n) => n + 1);
  }

  return (
    <div className="relative">
      <button
        type="button"
        role={counted ? undefined : "checkbox"}
        aria-checked={counted ? undefined : checked}
        aria-label={counted ? `Add ${each} to ${habit.name}. ${note}` : `${habit.name}, ${note}`}
        onClick={() => (counted ? setHabitAmount(habit.id, amount + step) : toggleHabit(habit.id))}
        className="pressable flex w-full flex-col items-center gap-2"
      >
        <span
          key={checked ? "done" : "open"}
          className={cn(
            "relative grid size-[52px] place-items-center rounded-full transition-colors duration-300",
            checked ? "done-pulse bg-accent text-on-hue" : "round text-ink",
          )}
        >
          {share > 0 && !checked ? (
            <span className="absolute inset-0">
              <ProgressRing value={share} size={52} stroke={4} track="transparent" />
            </span>
          ) : null}
          {checked && bursts > 0 ? <span key={bursts} className="burst absolute inset-0" aria-hidden="true" /> : null}
          {checked ? (
            <Check className="tick-pop relative size-6" strokeWidth={2.8} aria-hidden="true" />
          ) : (
            <HabitIcon name={habit.name} className="relative size-5" />
          )}
        </span>
        <span className="line-clamp-2 w-full px-0.5 text-center text-xs font-semibold leading-4 [overflow-wrap:anywhere]">
          <span key={caption} className={counted ? "step-in" : undefined}>
            {caption}
          </span>
        </span>
      </button>
      {counted && amount > 0 ? (
        <button
          type="button"
          aria-label={`Take ${each} off ${habit.name}`}
          onClick={() => setHabitAmount(habit.id, amount - step)}
          className="pressable absolute left-1/2 top-0 ml-2 -mt-3 grid size-11 place-items-center rounded-full"
        >
          <span className="pop-in grid size-6 place-items-center rounded-full bg-raised-2 text-ink shadow-[inset_0_0_0_1px_rgb(245_245_242/0.2)]">
            <Minus className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
          </span>
        </button>
      ) : null}
    </div>
  );
}

// ────────────────────────────────────────────────────────────── freeze ──

export function FreezeOffer({
  dates,
  streak,
  onUse,
  onDismiss,
}: {
  /** The missed days, oldest first. The last one is always yesterday. */
  dates: string[];
  streak: number;
  onUse: () => void;
  onDismiss: () => void;
}) {
  return (
    <section className="pane space-y-3" style={inHue("day")} aria-label="Streak freeze">
      <div className="flex items-start gap-3">
        <span className="round grid size-11 shrink-0 place-items-center rounded-full text-ink">
          <Snowflake className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-body font-semibold leading-5">Hold your {streak}-day streak</h2>
          <p className="pt-0.5 text-caption leading-[18px] text-ink-2">
            {dates.length === 1
              ? "Yesterday is still open. A freeze can cover it."
              : `${WEEKDAY_LONG[weekdayOf(dates[0])]} and yesterday are still open. Two freezes can cover them.`}{" "}
            You get two a week.
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button onClick={onUse} size="sm" className="flex-1">
          {dates.length === 1 ? "Use a freeze" : "Use two freezes"}
        </Button>
        <Button onClick={onDismiss} size="sm" variant="ghost" className="flex-1">
          Not now
        </Button>
      </div>
    </section>
  );
}

export function HabitsEmpty() {
  return (
    <Link
      href="/habits"
      className="pane pressable flex items-center gap-3"
      data-tour="habits"
    >
      <span className="min-w-0 flex-1">
        <span className="eyebrow block">Non-negotiables</span>
        <span className="block pt-1 text-body font-semibold leading-5">None yet</span>
        <span className="block pt-0.5 text-caption leading-[18px] text-ink-2">
          Add what you will do every day: steps, creatine, sleep.
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
    </Link>
  );
}
