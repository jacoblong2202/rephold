"use client";

import { Check, Footprints, Gauge as GaugeIcon, Play, Route, Timer } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Gauge } from "@/components/today/cards";
import { Tile } from "@/components/today/home";
import { WEEKDAY_LONG, weekDates, weekdayOf } from "@/lib/dates";
import { inHue } from "@/lib/habitLook";
import { haptic } from "@/lib/haptics";
import { formatHours, formatKm, formatPace, formatRunTime, paceOf, plannedRunsFor, planName, weekRuns, type Run, type RunPlan } from "@/lib/run";
import { movedMs, useTracker } from "@/lib/runTracker";

const BIG = "pane relative flex min-h-[148px] items-center justify-between gap-4 !rounded-[26px] !px-5 !py-[22px]";

/** Home's big running card: the run under way, today's run once done, the one planned, or an open invitation. */
export function RunCard({ today, runs, plans }: { today: string; runs: Run[]; plans: RunPlan[] }) {
  const { run: live } = useTracker();
  const done = runs.filter((r) => r.date === today).at(-1);
  const planned = plannedRunsFor(plans, today)[0];

  const frame = (href: string, aria: string, eyebrow: string, title: string, note: string, control: ReactNode) => (
    <section className={`${BIG} transition-transform duration-300 ease-out-quint has-[>a:active]:scale-[0.985]`} style={inHue("run")}>
      <Link href={href} aria-label={aria} className="absolute inset-0 rounded-[26px]" />
      <div className="pointer-events-none min-w-0">
        <p className="eyebrow !text-accent">{eyebrow}</p>
        <p className="line-clamp-2 pt-1 text-[2.25rem] font-bold leading-[2.5rem] tracking-[-0.03em] [overflow-wrap:anywhere]">{title}</p>
        <p className="truncate pt-1.5 text-callout text-ink-2">{note}</p>
      </div>
      {control}
    </section>
  );
  const start = (href: string, label: string, word: string) => (
    <Link
      href={href}
      onClick={() => haptic("medium")}
      aria-label={label}
      className="pressable relative flex size-24 shrink-0 flex-col items-center justify-center gap-1 rounded-full bg-cta text-sm font-bold text-on-cta"
    >
      <Play className="ml-0.5 size-6 fill-current" aria-hidden="true" />
      {word}
    </Link>
  );

  if (live) {
    return frame(
      "/running/run",
      `${live.name}, under way. Open it`,
      live.status === "running" ? "Running now" : "Paused",
      `${formatKm(live.distanceM)} km`,
      `${live.name} · ${formatRunTime(Math.floor(movedMs(live) / 1000))}`,
      start("/running/run", `Open ${live.name}`, "Open"),
    );
  }
  if (done) {
    return frame(
      `/running/summary?id=${done.id}`,
      `${formatKm(done.distance_m)} kilometres run today. View it`,
      "Done today",
      `${formatKm(done.distance_m)} km`,
      `${formatRunTime(done.duration_s)} · ${formatPace(paceOf(done.distance_m, done.duration_s))} /km`,
      <span className="pop-in pointer-events-none grid size-24 shrink-0 place-items-center rounded-full bg-accent text-on-hue" aria-hidden="true">
        <Check className="size-9" strokeWidth={2.6} />
      </span>,
    );
  }
  if (planned) {
    return frame(
      "/running",
      `${planName(planned)}, planned for today. Open Running`,
      "Today's run",
      planName(planned),
      "Planned for today",
      start(`/running/run?plan=${planned.id}`, `Start ${planName(planned)}`, "Start"),
    );
  }
  return frame(
    "/running",
    "No run planned today. Open Running",
    "Running",
    "Go for a run",
    plans.length > 0 ? "Nothing planned today" : "Any distance counts the day",
    start("/running/run", "Start a run", "Start"),
  );
}

/** Three small cards under the running card: the week's distance, its runs, and its pace. */
export function RunningTiles({ today, runs, plans, goalKm }: { today: string; runs: Run[]; plans: RunPlan[]; goalKm: number | null }) {
  const week = weekRuns(runs, plans, today);
  const target = goalKm ?? (week.plannedKm > 0 ? week.plannedKm : null);
  const pace = paceOf(week.distanceM, week.seconds);
  return (
    <div className="grid grid-cols-3 gap-2" style={inHue("run")}>
      <Tile
        href="/running"
        aria={`${formatKm(week.distanceM, 1)} kilometres this week${target ? ` of ${target}` : ""}. Open Running`}
        value={formatKm(week.distanceM, 1)}
        unit={target ? ` / ${Math.round(target)} km` : " km"}
        label="This week"
      >
        <Gauge value={target ? week.distanceM / (target * 1000) : 0} size={60} stroke={6} color="var(--color-run)">
          <Route className="size-5 text-run" strokeWidth={2} />
        </Gauge>
      </Tile>
      <Tile
        href="/running"
        aria={`${week.done} ${week.planned ? `of ${week.planned} ` : ""}runs this week. Open Running`}
        value={week.done}
        unit={week.planned ? ` / ${week.planned}` : undefined}
        label="Runs"
      >
        <Gauge value={week.planned ? week.done / week.planned : week.done > 0 ? 1 : 0} size={60} stroke={6} color="var(--color-run)">
          <Footprints className="size-5 text-run" strokeWidth={2} />
        </Gauge>
      </Tile>
      <Tile
        href="/progress?open=running"
        aria={pace ? `Average pace this week ${formatPace(pace)} a kilometre. Open Progress` : "No pace yet this week. Open Progress"}
        value={formatPace(pace)}
        unit={pace ? " /km" : undefined}
        label={week.seconds > 0 ? formatHours(week.seconds) : "Pace"}
      >
        <Gauge value={week.seconds > 0 ? 1 : 0} size={60} stroke={6} color="var(--color-run)">
          {pace ? <GaugeIcon className="size-5 text-run" strokeWidth={2} /> : <Timer className="size-5 text-ink-3" strokeWidth={2} />}
        </Gauge>
      </Tile>
    </div>
  );
}

/** This week's runs, a row each: the ones done, then the ones still planned. */
export function WeekRuns({ today, runs, plans }: { today: string; runs: Run[]; plans: RunPlan[] }) {
  const dates = weekDates(today);
  const done = runs.filter((r) => r.date >= dates[0] && r.date <= dates[6]);
  // A planned run is taken as done by a run on its day, whether or not it was started from the plan.
  const open = dates.flatMap((date) => (done.some((r) => r.date === date) ? [] : plannedRunsFor(plans, date).map((plan) => ({ date, plan }))));
  if (done.length === 0 && open.length === 0) {
    return (
      <Link href="/running" className="pane pressable flex flex-col items-center gap-3 !rounded-[22px] !py-7 text-center">
        <span className="round grid size-12 place-items-center rounded-full text-ink-2" aria-hidden="true">
          <Footprints className="size-5" strokeWidth={1.8} />
        </span>
        <span className="text-callout text-ink-2">No runs this week yet. Plan one and it shows up on its day</span>
      </Link>
    );
  }
  const when = (date: string) => (date === today ? "Today" : WEEKDAY_LONG[weekdayOf(date)]);
  const ROW = "pane pressable flex w-full items-center gap-3 !rounded-[22px] !px-3.5 !py-3";
  return (
    <ul className="space-y-2" style={inHue("run")}>
      {done.map((run) => (
        <li key={run.id}>
          <Link href={`/running/summary?id=${run.id}`} aria-label={`${when(run.date)}: ${run.name}, ${formatKm(run.distance_m)} kilometres. Done. Open it`} className={ROW}>
            <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-cta text-on-cta" aria-hidden="true">
              <Check className="size-5" strokeWidth={2.4} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body font-semibold leading-5">{run.name}</span>
              <span className="block truncate text-xs leading-4 text-ink-2">
                {when(run.date)} · {formatRunTime(run.duration_s)} · {formatPace(paceOf(run.distance_m, run.duration_s))} /km
              </span>
            </span>
            <span className="num shrink-0 text-[1.0625rem]">{formatKm(run.distance_m)} km</span>
          </Link>
        </li>
      ))}
      {open.map(({ date, plan }) => {
        const state = date < today ? "Not done" : date === today ? "Up next" : "Planned";
        return (
          <li key={`${date}:${plan.id}`}>
            <Link href={date === today ? `/running/run?plan=${plan.id}` : "/running"} aria-label={`${when(date)}: ${planName(plan)}. ${state}`} className={ROW}>
              <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-fill text-run" aria-hidden="true">
                <Footprints className="size-5" strokeWidth={1.9} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-semibold leading-5">{planName(plan)}</span>
                <span className="block truncate text-xs leading-4 text-ink-2">{when(date)}</span>
              </span>
              <span className={`shrink-0 text-xs font-semibold ${date === today ? "text-ink" : "text-ink-2"}`}>{state}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
