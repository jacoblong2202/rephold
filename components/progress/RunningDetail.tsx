"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Stat } from "@/components/ui/Stat";
import { cn } from "@/lib/cn";
import { addDays, formatShort, weekStart } from "@/lib/dates";
import type { Period } from "@/lib/overview";
import { bestEfforts, formatHours, formatKm, formatPace, formatRunTime, paceOf, type Run } from "@/lib/run";
import { Block, ListBlock, MiniBars, plural, ProgressCard, ROW } from "./parts";

type Tally = {
  runs: Run[];
  distanceM: number;
  seconds: number;
  /** Metres in each bar of the range. */
  perBucket: number[];
  longest: Run | null;
};

function tally(runs: Run[], period: Period): Tally {
  const inside = runs.filter((r) => r.date >= period.from && r.date <= period.to);
  return {
    runs: inside,
    distanceM: inside.reduce((sum, r) => sum + r.distance_m, 0),
    seconds: inside.reduce((sum, r) => sum + r.duration_s, 0),
    perBucket: period.buckets.map((b) => inside.filter((r) => r.date >= b.from && r.date <= b.to).reduce((sum, r) => sum + r.distance_m, 0)),
    longest: inside.reduce<Run | null>((max, r) => (!max || r.distance_m > max.distance_m ? r : max), null),
  };
}

const QUIET = "text-[0.9375rem] leading-5 text-ink-2";

/** Running on the Progress page: how far in the range, over its bars. */
export function RunningCard({ period, runs, onOpen }: { period: Period; runs: Run[]; onOpen: () => void }) {
  const t = tally(runs, period);
  const best5 = bestEfforts(t.runs).find((b) => b.km === 5);
  return (
    <ProgressCard
      hue="run"
      label={`Running: ${formatKm(t.distanceM, 1)} kilometres in ${plural(t.runs.length, "run")} ${period.phrase}`}
      onOpen={onOpen}
      delay={40}
      className="px-[22px] pb-5 pt-5"
    >
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow !text-accent pb-1.5">Running</p>
          <span className="num whitespace-nowrap text-[2.75rem] leading-[2.75rem]">
            {formatKm(t.distanceM, 1)}
            <span className="text-[1rem] font-medium text-ink-2"> km</span>
          </span>
          <p className={cn("pt-1", QUIET)}>{t.runs.length === 0 ? `no runs ${period.phrase}` : `${plural(t.runs.length, "run")} · ${formatHours(t.seconds)}`}</p>
        </div>
        <MiniBars bars={t.perBucket.map((value) => ({ value, on: true }))} className="h-12 w-[46%]" />
      </div>
      {t.runs.length > 0 ? (
        <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[0.875rem] leading-[1.375rem] text-ink-2">
          <span>
            <span className="num text-[1.1875rem] text-ink">{formatPace(paceOf(t.distanceM, t.seconds))}</span> /km average
          </span>
          {t.longest ? (
            <span>
              <span className="num text-[1.1875rem] text-ink">{formatKm(t.longest.distance_m, 1)}</span> km longest
            </span>
          ) : null}
          {best5 ? (
            <span>
              <span className="num text-[1.1875rem] text-ink">{formatRunTime(best5.seconds)}</span> best 5 km
            </span>
          ) : null}
        </p>
      ) : null}
    </ProgressCard>
  );
}

/** The pace of each run in order, as a line: lower on the page is slower. */
function PaceLine({ runs }: { runs: Run[] }) {
  const paces = runs.map((r) => paceOf(r.distance_m, r.duration_s)).filter((p): p is number => p !== null);
  if (paces.length < 2) return <p className="text-callout text-ink-2">Two runs in this range draw a line here.</p>;
  const W = 320;
  const H = 96;
  const min = Math.min(...paces);
  const span = Math.max(Math.max(...paces) - min, 1);
  const at = (p: number, i: number) => [8 + (i / (paces.length - 1)) * (W - 16), 10 + ((p - min) / span) * (H - 20)] as const;
  const d = paces.map((p, i) => `${i === 0 ? "M" : "L"}${at(p, i)[0].toFixed(1)} ${at(p, i)[1].toFixed(1)}`).join("");
  const last = at(paces[paces.length - 1], paces.length - 1);
  const change = paces[paces.length - 1] - paces[0];
  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full" role="img" aria-label={`Pace over ${paces.length} runs, from ${formatPace(paces[0])} to ${formatPace(paces[paces.length - 1])} a kilometre`}>
        <path d={d} fill="none" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={last[0]} cy={last[1]} r="5" fill="var(--color-accent)" />
      </svg>
      <div className="flex justify-between text-caption text-ink-2">
        <span>Fastest {formatPace(min)} /km</span>
        <span>{Math.abs(change) < 3 ? "Level across the range" : `${formatRunTime(Math.abs(change))} /km ${change < 0 ? "quicker" : "slower"} than the first`}</span>
      </div>
    </div>
  );
}

/** Running in full: the pace line, each week against the goal, the best efforts, and the runs behind them. */
export function RunningDetail({ period, runs, goalKm, today }: { period: Period; runs: Run[]; goalKm: number | null; today: string }) {
  if (runs.length === 0) {
    return (
      <div className="space-y-4">
        <p className="text-callout text-ink-2">Your runs build up here: how far, how fast, and your best over each distance.</p>
        <Button variant="primary" className="w-full" href="/running/run">
          Start a run
        </Button>
      </div>
    );
  }
  const t = tally(runs, period);
  // The last four weeks, whatever range is picked: a weekly goal only means something by the week.
  const thisWeek = weekStart(today);
  const weeks = [3, 2, 1, 0].map((back) => {
    const from = addDays(thisWeek, -7 * back);
    const to = addDays(from, 6);
    return { from, label: back === 0 ? "This week" : formatShort(from), m: runs.filter((r) => r.date >= from && r.date <= to).reduce((sum, r) => sum + r.distance_m, 0) };
  });
  const weekMax = Math.max(...weeks.map((w) => w.m), (goalKm ?? 0) * 1000, 1);
  const bests = bestEfforts(runs);
  const longest = runs.reduce<Run | null>((max, r) => (!max || r.distance_m > max.distance_m ? r : max), null);
  const newest = [...t.runs].reverse().slice(0, 10);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Distance" value={formatKm(t.distanceM, 1)} unit="km" />
        <Stat label="Runs" value={String(t.runs.length)} />
        <Stat label="Average" value={formatPace(paceOf(t.distanceM, t.seconds))} unit="/km" />
      </div>

      <Block title="Pace">
        <PaceLine runs={t.runs} />
      </Block>

      <Block title="Distance each week" trailing={goalKm ? <span className="text-caption text-ink-2">Goal {goalKm} km</span> : undefined}>
        <ul className="space-y-2">
          {weeks.map((w) => (
            <li key={w.from} className="flex min-h-11 items-center gap-3 text-callout">
              <span className="w-[5.25rem] shrink-0 text-ink-2">{w.label}</span>
              <span className="relative h-2.5 min-w-0 flex-1 rounded-full bg-white/[0.07]">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${(w.m / weekMax) * 100}%` }} />
                {goalKm ? <span className="absolute -inset-y-1 w-0.5 rounded-full bg-ink/60" style={{ left: `${((goalKm * 1000) / weekMax) * 100}%` }} aria-hidden="true" /> : null}
              </span>
              <span className="num w-14 shrink-0 text-right text-[1.0625rem]">{formatKm(w.m, 1)}</span>
            </li>
          ))}
        </ul>
      </Block>

      <Block title="Best efforts">
        <div className="grid grid-cols-2 gap-2">
          {bests.map((b) => (
            <Link key={b.km} href={`/running/summary?id=${b.runId}`} className="pressable rounded-[18px] bg-white/[0.05] px-3 py-3">
              <p className="num text-[1.625rem] leading-7">{formatRunTime(b.seconds)}</p>
              <p className="truncate text-caption text-ink-2">
                {b.km} km · {formatShort(b.date)}
              </p>
            </Link>
          ))}
          {longest ? (
            <Link href={`/running/summary?id=${longest.id}`} className="pressable rounded-[18px] bg-white/[0.05] px-3 py-3">
              <p className="num text-[1.625rem] leading-7">
                {formatKm(longest.distance_m, 1)}
                <span className="text-caption text-ink-2"> km</span>
              </p>
              <p className="truncate text-caption text-ink-2">Longest · {formatShort(longest.date)}</p>
            </Link>
          ) : null}
        </div>
      </Block>

      {newest.length > 0 ? (
        <ListBlock title="Runs" caption={period.phrase}>
          {newest.map((run) => (
            <li key={run.id}>
              <Link href={`/running/summary?id=${run.id}`} className={ROW}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold">{run.name}</span>
                  <span className="block truncate text-caption text-ink-2">
                    {formatShort(run.date)} · {formatRunTime(run.duration_s)} · {formatPace(paceOf(run.distance_m, run.duration_s))} /km
                  </span>
                </span>
                <span className="num shrink-0 text-[1.0625rem]">{formatKm(run.distance_m)} km</span>
                <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ListBlock>
      ) : null}
    </div>
  );
}
