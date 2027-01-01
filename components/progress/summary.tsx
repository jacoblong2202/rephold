"use client";

import { ArrowRight, Award, Minus, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Hex } from "@/components/milestones/BadgeMark";
import { Segmented } from "@/components/ui/controls";
import { FlameMark } from "@/components/ui/FlameMark";
import { cn } from "@/lib/cn";
import { addDays, formatDayMonth, fromISO, WEEKDAY_SHORT, weekDates, weekdayOf } from "@/lib/dates";
import { inHue } from "@/lib/habitLook";
import type { ProgressSession } from "@/lib/progress";
import type { VolumeOf } from "@/lib/session";
import { fromKg, type Unit } from "@/lib/units";
import { bodyWeightIn, changeOver, daysSinceWeighIn, formatBodyWeight, goalOutlook, type WeighIn } from "@/lib/weight";
import { changeWords } from "./cards";

const TITLE = "text-[1.125rem] font-bold leading-6 tracking-[-0.01em]";
const goalDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** The streak and the badges, side by side. Either one opens Milestones. */
export function StreakBadges({ streak, earned }: { streak: number; earned: number | null }) {
  const tile = "pane pressable flex flex-col items-center gap-2 !rounded-[26px] !py-5 text-center";
  return (
    <div className="grid grid-cols-2 gap-3">
      <Link href="/milestones" className={tile} aria-label={`${streak} day streak. Open Milestones`}>
        <FlameMark size={64} lit={streak > 0} className="text-ink-3" />
        <span className="num text-[1.75rem] leading-7" aria-hidden="true">
          {streak}
        </span>
        <span className="text-callout font-semibold text-ink-2" aria-hidden="true">
          Day streak
        </span>
      </Link>
      <Link
        href="/milestones"
        className={tile}
        aria-label={`${earned === null ? "Badges" : `${earned} badges earned`}. Open Milestones`}
      >
        <Hex size={64} color="linear-gradient(160deg, #3b4152, #181b24)" className="text-habit">
          <Award className="size-7" strokeWidth={1.8} />
        </Hex>
        <span className="num text-[1.75rem] leading-7" aria-hidden="true">
          {earned ?? "–"}
        </span>
        <span className="text-callout font-semibold text-ink-2" aria-hidden="true">
          Badges earned
        </span>
      </Link>
    </div>
  );
}

/** Where the weight stands against the goal, and the button that logs a new weigh-in. */
export function CurrentWeight({
  weighIns,
  goalKg,
  goalDate,
  unit,
  today,
  onLog,
}: {
  weighIns: WeighIn[];
  goalKg: number | null;
  goalDate: string | null;
  unit: Unit;
  today: string;
  onLog: () => void;
}) {
  const latest = weighIns.at(-1) ?? null;
  const outlook = goalKg === null ? null : goalOutlook(weighIns, goalKg, goalDate, today);
  const since = daysSinceWeighIn(weighIns, today);
  return (
    <section className="pane space-y-3 !rounded-[26px]" style={inHue("weight")} aria-label="Current weight">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-callout text-ink-2">Current weight</p>
          <p className="num pt-0.5 text-[2rem] leading-9">{latest ? formatBodyWeight(latest.weight_kg, unit) : `– ${unit}`}</p>
        </div>
        <div className="shrink-0 text-right">
          <button
            type="button"
            onClick={onLog}
            className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full bg-cta px-4 text-callout font-bold text-on-cta"
          >
            Log weight
            <ArrowRight className="size-4" strokeWidth={2.4} aria-hidden="true" />
          </button>
          <p className="pt-1.5 text-xs text-ink-2">
            {since === null ? "No weigh-ins yet" : since === 0 ? "Weighed today" : `Last weigh-in: ${since} day${since === 1 ? "" : "s"} ago`}
          </p>
        </div>
      </div>
      {latest && goalKg !== null && outlook ? (
        <>
          <div
            className="h-2 overflow-hidden rounded-full bg-white/[0.12]"
            role="img"
            aria-label={`${Math.round(outlook.share * 100)}% of the way to your goal`}
          >
            <div className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out-quint" style={{ width: `${outlook.share * 100}%` }} />
          </div>
          <div className="flex justify-between text-caption text-ink-2">
            <span>
              Start <b className="font-semibold text-ink">{formatBodyWeight(weighIns[0].weight_kg, unit)}</b>
            </span>
            <span>
              Goal <b className="font-semibold text-ink">{formatBodyWeight(goalKg, unit)}</b>
            </span>
          </div>
          <p className="text-caption text-ink-2">
            {outlook.reached ? (
              "You're at your goal."
            ) : outlook.date ? (
              <>
                {outlook.date.from === "trend" ? "At your goal by" : "Planned for"}{" "}
                <b className="font-semibold text-ink">{goalDay.format(fromISO(outlook.date.on))}</b>
              </>
            ) : (
              `${bodyWeightIn(outlook.leftKg, unit).toFixed(1)} ${unit} to go`
            )}
          </p>
        </>
      ) : (
        <p className="text-caption text-ink-2">
          {latest ? "Set a goal weight in Profile to see how far there is to go." : "Log your weight to start the line."}
        </p>
      )}
    </section>
  );
}

const WEEKS = [
  { value: "0", label: "This wk" },
  { value: "1", label: "Last wk" },
  { value: "2", label: "2 wk ago" },
  { value: "3", label: "3 wk ago" },
];

/** One week of training: how many workouts, how much was lifted, and a bar for each day. */
export function WeeklyTraining({
  sessions,
  volumeOf,
  unit,
  today,
}: {
  sessions: ProgressSession[];
  volumeOf: VolumeOf;
  unit: Unit;
  today: string;
}) {
  const [back, setBack] = useState("0");
  const week = weekDates(addDays(today, -7 * Number(back)));
  const inWeek = sessions.filter((s) => s.completed_at && s.date >= week[0] && s.date <= week[6]);
  const byDay = week.map((date) => inWeek.filter((s) => s.date === date).reduce((sum, s) => sum + volumeOf(s.set_logs, s.date), 0));
  const lifted = byDay.reduce((a, b) => a + b, 0);
  const sets = inWeek.reduce((sum, s) => sum + s.set_logs.length, 0);
  const top = Math.max(...byDay, 1);
  const amount = (kg: number) => Math.round(fromKg(kg, unit)).toLocaleString("en-GB");
  const stat = (label: string, value: string, word?: string) => (
    <div className="min-w-0">
      <p className="text-xs text-ink-2">{label}</p>
      <p className="num truncate pt-0.5 text-[1.5rem] leading-7">
        {value}
        {word ? <span className="text-xs font-medium text-ink-2"> {word}</span> : null}
      </p>
    </div>
  );
  return (
    <section className="pane space-y-3.5 !rounded-[26px]" style={inHue("train")} aria-label="Weekly training">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={TITLE}>Weekly training</h2>
        <p className="text-xs text-ink-2">
          {formatDayMonth(week[0])} – {formatDayMonth(week[6])}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {stat("Workouts", String(inWeek.length))}
        {stat("Lifted", amount(lifted), unit)}
        {stat("Sets", String(sets))}
      </div>
      <ol className="grid grid-cols-7 border-t border-dashed border-white/15 pt-2" aria-label="Weight lifted each day">
        {week.map((date, i) => (
          <li key={date} className="flex h-[132px] flex-col items-center justify-end gap-1.5">
            <span className="sr-only">{`${WEEKDAY_SHORT[weekdayOf(date)]}: ${byDay[i] > 0 ? `${amount(byDay[i])} ${unit}` : "nothing"}`}</span>
            <span
              aria-hidden="true"
              className={cn("w-3 rounded-full transition-[height] duration-500 ease-out-quint", byDay[i] > 0 ? "bg-accent" : "bg-white/15")}
              style={{ height: byDay[i] > 0 ? Math.max(8, (byDay[i] / top) * 104) : 3 }}
            />
            <span aria-hidden="true" className={cn("text-xs", date === today ? "font-semibold text-ink" : "text-ink-2")}>
              {WEEKDAY_SHORT[weekdayOf(date)]}
            </span>
          </li>
        ))}
      </ol>
      <Segmented label="Which week" options={WEEKS} value={back} onChange={setBack} />
    </section>
  );
}

const SPANS: { label: string; days: number | null }[] = [
  { label: "3 day", days: 3 },
  { label: "7 day", days: 7 },
  { label: "14 day", days: 14 },
  { label: "30 day", days: 30 },
  { label: "90 day", days: 90 },
  { label: "All time", days: null },
];

/** How the weight has moved over a few spans of time, each against the weigh-in from back then. */
export function WeightChanges({ weighIns, unit, today }: { weighIns: WeighIn[]; unit: Unit; today: string }) {
  return (
    <section className="pane !rounded-[26px]" style={inHue("weight")} aria-label="Weight changes">
      <h2 className={cn(TITLE, "pb-1.5")}>Weight changes</h2>
      <ul className="divide-y divide-line">
        {SPANS.map(({ label, days }) => {
          const change = changeOver(weighIns, days, today);
          const moved = change !== null && bodyWeightIn(Math.abs(change), unit) >= 0.05;
          const Icon = !moved ? Minus : change > 0 ? TrendingUp : TrendingDown;
          return (
            <li key={label} className="flex min-h-11 items-center gap-3 text-callout">
              <span className="w-16 shrink-0 text-ink-2">{label}</span>
              <Icon className={cn("size-5 shrink-0", moved ? "text-accent" : "text-ink-3")} strokeWidth={2} aria-hidden="true" />
              <span className={cn("flex-1 text-right", change === null ? "text-ink-3" : moved ? "font-semibold text-ink" : "text-ink-2")}>
                {change === null ? "No weigh-in that far back" : changeWords(change, unit)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
