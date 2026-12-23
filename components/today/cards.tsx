"use client";

import { RollingNumber } from "@/components/ui/motion";
import { Camera, Check, ChevronRight, Minus, Play, Plus, Snowflake } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Bar } from "@/components/diet/MacroGoals";
import { Button, IconButton, Spinner } from "@/components/ui/Button";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { cn } from "@/lib/cn";
import { WEEKDAY_LONG, weekdayOf } from "@/lib/dates";
import { canScanLive } from "@/lib/food";
import { haptic } from "@/lib/haptics";
import { handOffScan } from "@/lib/scanHandoff";
import type { Row } from "@/lib/database.types";
import type { DayInfo, Habit } from "@/lib/day";
import { useStore } from "@/lib/store";
import { inHue, tint } from "@/lib/habitLook";
import { formatAmount, isCounted } from "@/lib/habits";
import { MACRO_TONE } from "@/lib/macros";
import { countLabel } from "@/components/habits/Counter";
import { HabitIcon } from "@/components/habits/HabitIcon";

const TIME_LABEL: Record<string, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
  anytime: "Any time",
};
export const timeLabel = (t: string) => TIME_LABEL[t] ?? "Any time";

// ───────────────────────────────────────────────────────────── session ──

/**
 * Today's workout as a small card beside the weight card. The card opens the week, where a
 * workout can be moved or skipped; the round button starts it, carries on, or shows what was done.
 */
export function SessionCard({ day, hasWorkouts }: { day: DayInfo; hasWorkouts: boolean }) {
  const router = useRouter();
  const { startSession } = useStore();
  const [starting, setStarting] = useState(false);

  if (!hasWorkouts) {
    return (
      <SmallCard href="/training/workout" label="Workout" value="Add one" aria="No workouts yet. Add one">
        <span className="round grid size-11 shrink-0 place-items-center rounded-full" aria-hidden="true">
          <Plus className="size-[19px]" />
        </span>
      </SmallCard>
    );
  }

  if (day.restDay) {
    return <SmallCard href="/training" label="Workout" value="Rest day" aria="Rest day. See your week" />;
  }

  const workout = day.scheduled.find((w) => w.id === day.session?.workout_id) ?? day.scheduled[0];
  const inProgress = Boolean(day.session && !day.session.completed_at);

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
      <SmallCard
        href={day.session ? `/training/session?id=${day.session.id}` : "/training"}
        label="Done today"
        value={name}
        aria={`${name}, done today. View it`}
      >
        <span className="pop-in grid size-9 shrink-0 place-items-center rounded-full bg-accent text-on-hue" aria-hidden="true">
          <Check className="size-5" strokeWidth={3} />
        </span>
      </SmallCard>
    );
  }

  return (
    <SmallCard
      href="/training"
      label={inProgress ? "In progress" : "Workout"}
      value={workout.name}
      aria={`${workout.name}${inProgress ? ", in progress" : ""}. Open your week to move or skip it`}
    >
      <button
        type="button"
        onClick={start}
        disabled={starting}
        aria-label={`${inProgress ? "Continue" : "Start"} ${workout.name}`}
        className="pressable pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full bg-cta text-on-cta"
      >
        {starting ? <Spinner /> : <Play className="ml-0.5 size-4 fill-current" aria-hidden="true" />}
      </button>
    </SmallCard>
  );
}

/** An 88px card: a small label over one value, the whole of it a link, with room for one round control. */
export function SmallCard({
  href,
  label,
  value,
  aria,
  hue = "train",
  children,
}: {
  href: string;
  label: string;
  value: ReactNode;
  aria: string;
  hue?: "train" | "weight";
  children?: ReactNode;
}) {
  return (
    <section
      className="material tint relative flex h-[88px] min-w-0 items-center justify-between gap-2 pl-5 pr-3.5 transition-transform duration-300 ease-out-quint has-[>a:active]:scale-[0.975]"
      style={{ ...tint(hue), ...inHue(hue) }}
    >
      <Link href={href} aria-label={aria} className="absolute inset-0 rounded-card" />
      <div className="pointer-events-none relative min-w-0 space-y-1">
        <p className="text-caption leading-[18px] text-ink-2">{label}</p>
        <p className="truncate text-[1.3125rem] font-semibold leading-7 tracking-[-0.02em]">{value}</p>
      </div>
      {children ? <div className="pointer-events-none relative shrink-0">{children}</div> : null}
    </section>
  );
}

// ─────────────────────────────────────────────────────────── nutrition ──

/** The day's food as the one big card on Today: calories large, protein under them, and the camera. */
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

  return (
    <section
      className="material tint flex flex-col items-center !rounded-hero px-[22px] pb-5 pt-[22px]"
      style={{ ...tint("food"), ...inHue("food") }}
      aria-label="Food"
      data-tour="food"
    >
      {/* Before the first meal the number is the day's plan, not a nought. */}
      <RollingNumber
        value={eaten ? day.calories : (goal ?? 0)}
        className="num hero-in block text-[5.75rem] leading-[5rem] tracking-[-0.02em]"
      />
      <p className="pt-2.5 text-callout leading-5 text-ink-2">
        {goal === null ? "kcal today" : eaten ? `of ${whole(goal)} kcal` : "kcal to eat today"}
      </p>
      {goal !== null ? (
        <div className="w-full pt-[18px]">
          <Bar label="Calories" total={day.calories} goal={goal} />
        </div>
      ) : null}
      <div className="flex w-full items-center gap-3 pt-4">
        <span className="text-[0.875rem] leading-5 text-ink-2">Protein</span>
        <div className="flex-1">
          <Bar label="Protein" total={day.proteinTotal} goal={day.proteinTarget} tone={MACRO_TONE.carbs.bar} thin />
        </div>
        <span className="num text-body leading-5">
          <RollingNumber value={day.proteinTotal} />
          <span className="font-medium text-ink-2"> / {whole(day.proteinTarget)} g</span>
        </span>
      </div>
      <div className="flex w-full gap-2.5 pt-5">
        <Button variant="primary" size="lg" className="flex-1" onClick={scan}>
          <Camera className="size-[21px]" strokeWidth={1.9} aria-hidden="true" />
          Scan food
        </Button>
        <IconButton label="Log food" href="/diet" className="!size-[58px]">
          <Plus className="size-[21px]" strokeWidth={1.9} aria-hidden="true" />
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

// ────────────────────────────────────────────────────────────── habits ──

/**
 * Today's habits as a row of circles, four across. A ring runs round each: all the way for a
 * tick, bit by bit for a count, and a done one fills with the habit colour.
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
      aria-label={`Habits, ${done} of ${habits.length} done`}
      data-tour="habits"
      className="pt-3"
      style={inHue("habit")}
    >
      <ul className={cn("grid grid-cols-4 gap-y-4", habits.length < 4 && "justify-items-center")}>
        {habits.map((h, i) => (
          <li key={h.id} className="pop-in flex justify-center" style={{ animationDelay: `${120 + i * 45}ms` }}>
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
  // A count under way shows how far it has got in place of the name's second line.
  const caption =
    counted && amount > 0 && !checked ? `${formatAmount(amount)}${habit.unit ? ` ${habit.unit}` : ""}` : habit.name;

  return (
    <div className="relative w-[76px]">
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
            "relative grid size-[62px] place-items-center rounded-full transition-colors duration-300",
            checked ? "done-pulse bg-accent text-on-hue" : "bg-accent/[0.09] text-accent",
          )}
        >
          <span className="absolute inset-0">
            <ProgressRing value={share} size={62} stroke={3} track="color-mix(in oklab, var(--color-accent) 22%, transparent)" />
          </span>
          <HabitIcon name={habit.name} className="relative size-6" />
        </span>
        <span className="line-clamp-2 w-full text-center text-caption font-medium leading-[18px] text-[#d5d6da] [overflow-wrap:anywhere]">
          <span key={caption} className={counted ? "num step-in font-medium" : undefined}>
            {caption}
          </span>
        </span>
      </button>
      {counted && amount > 0 ? (
        <button
          type="button"
          aria-label={`Take ${each} off ${habit.name}`}
          onClick={() => setHabitAmount(habit.id, amount - step)}
          className="pressable absolute -right-2.5 -top-2.5 grid size-11 place-items-center rounded-full"
        >
          <span className="pop-in grid size-6 place-items-center rounded-full bg-raised-2 text-ink shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]">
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
    <section className="material tint space-y-3 p-4" style={tint("day")} aria-label="Streak freeze">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-day/20 text-day">
          <Snowflake className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-headline font-semibold">Hold your {streak}-day streak</h2>
          <p className="text-callout text-ink-2">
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
      className="material tint pressable flex items-center gap-4 px-5 py-4"
      style={tint("habit")}
      data-tour="habits"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-headline font-semibold">No habits yet</span>
        <span className="block text-callout text-ink-2">Add what you want to tick off daily: steps, creatine, sleep.</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
    </Link>
  );
}
