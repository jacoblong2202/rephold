"use client";

import { Dumbbell } from "@/components/ui/icons";
import { useCallback, useEffect, useState } from "react";
import { EmptyState, ErrorState, SectionLabel, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import type { Row } from "@/lib/database.types";
import { formatDayMonth } from "@/lib/dates";
import { useStore } from "@/lib/store";
import { ExerciseDemo } from "./ExerciseDemo";
import { bandLabel, estimate1rm, formatNumber, formatSet, formatWeight, fromKg } from "@/lib/units";

type LogWithDate = Row<"set_logs"> & { session: { date: string } | null };
type SessionGroup = { sessionId: string; date: string; sets: LogWithDate[]; top: number };

/**
 * How the exercise is done, then its bests, its top set over time and every session it was logged in.
 * On its own page the blocks are cards; inside a pop-up they sit flat on the sheet.
 */
export function ExerciseHistory({ name, inSheet = false }: { name: string; inSheet?: boolean }) {
  return (
    <div className="space-y-3">
      <ExerciseDemo name={name} inSheet={inSheet} />
      <History name={name} inSheet={inSheet} />
    </div>
  );
}

function History({ name, inSheet }: { name: string; inSheet: boolean }) {
  const { supabase, data, unit, exerciseInfo } = useStore();
  const [groups, setGroups] = useState<SessionGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const userId = data?.userId;
  const card = inSheet ? "rounded-tile border border-line bg-fill" : "material";

  const fetchGroups = useCallback(async (): Promise<SessionGroup[] | null> => {
    const { data: rows, error } = await supabase
      .from("set_logs")
      .select("*, session:workout_sessions(date)")
      .eq("exercise_name", name)
      .order("created_at", { ascending: false })
      .limit(400);
    if (error) return null;

    const bySession = new Map<string, SessionGroup>();
    for (const row of rows as LogWithDate[]) {
      const g = bySession.get(row.session_id) ?? {
        sessionId: row.session_id,
        date: row.session?.date ?? row.created_at.slice(0, 10),
        sets: [],
        top: 0,
      };
      g.sets.push(row);
      g.top = Math.max(g.top, Number(row.weight_kg));
      bySession.set(row.session_id, g);
    }
    const list = [...bySession.values()].sort((a, b) => b.date.localeCompare(a.date));
    list.forEach((g) => g.sets.sort((a, b) => a.set_number - b.set_number));
    return list;
  }, [supabase, name]);

  const apply = useCallback((list: SessionGroup[] | null) => {
    if (list) setGroups(list);
    else setFailed(true);
  }, []);

  useEffect(() => {
    if (!userId || !name) return;
    let live = true;
    void fetchGroups().then((list) => {
      if (live) apply(list);
    });
    return () => {
      live = false;
    };
  }, [userId, name, fetchGroups, apply]);

  if (failed) {
    return (
      <ErrorState
        onRetry={() => {
          setFailed(false);
          void fetchGroups().then(apply);
        }}
      />
    );
  }

  if (groups === null) {
    return (
      <div role="status" aria-label="Loading exercise" className="space-y-3">
        <Skeleton className="h-[96px] w-full !rounded-card" />
        <Skeleton className="h-[170px] w-full !rounded-card" />
        <Skeleton className="h-[220px] w-full !rounded-card" />
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <EmptyState
        icon={<Dumbbell className="size-6" aria-hidden="true" />}
        title="Nothing logged yet"
        body="Log this exercise in a workout and its history builds here."
      />
    );
  }

  const timed = exerciseInfo(name)?.timed ?? false;
  const all = groups.flatMap((g) => g.sets);
  const heaviest = all.reduce((best, l) => (Number(l.weight_kg) > Number(best.weight_kg) ? l : best));
  const best1rm = Math.max(...all.map((l) => estimate1rm(l.weight_kg, l.reps)));
  const mostReps = Math.max(...all.map((l) => l.reps));
  const weighted = Number(heaviest.weight_kg) > 0;
  const topBand = Math.max(0, ...all.map((l) => l.band ?? 0));
  const prSession = [...groups].reverse().find((g) => g.top === Number(heaviest.weight_kg));

  // Oldest → newest for the chart, last 12 sessions.
  const series = [...groups].reverse().slice(-12);
  const max = Math.max(...series.map((g) => g.top), 1);
  const min = Math.min(...series.map((g) => g.top));
  const floor = Math.max(0, min - (max - min || max * 0.2));

  return (
    <div className="space-y-3">
      <section className={cn(card, "grid grid-cols-3 divide-x divide-line py-4")} aria-label="Personal records">
        {weighted ? (
          <>
            <Stat label="Heaviest" value={formatNumber(fromKg(heaviest.weight_kg, unit))} unit={unit} />
            {timed ? (
              <Stat label="Sets" value={String(all.length)} />
            ) : (
              <Stat label="Est. 1RM" value={formatNumber(Math.round(fromKg(best1rm, unit) * 2) / 2)} unit={unit} />
            )}
          </>
        ) : (
          <>
            {topBand > 0 ? (
              <Stat label="Heaviest band" value={bandLabel(topBand, true) ?? ""} />
            ) : (
              <Stat label="Type" value="BW" />
            )}
            <Stat label="Sets" value={String(all.length)} />
          </>
        )}
        {timed ? (
          <Stat label="Longest" value={String(mostReps)} unit="s" />
        ) : (
          <Stat label="Most reps" value={String(mostReps)} />
        )}
      </section>

      {series.length > 1 && weighted ? (
        <section className={cn(card, "p-4")} aria-label="Top set by session">
          <div className="flex items-baseline justify-between pb-3">
            <h2 className="text-headline font-semibold">Top set</h2>
            <p className="text-caption text-ink-3">Last {series.length} sessions</p>
          </div>
          <div
            className="flex h-28 items-end gap-1.5"
            role="img"
            aria-label={`Top set weight went from ${formatWeight(series[0].top, unit)} to ${formatWeight(series[series.length - 1].top, unit)}`}
          >
            {series.map((g) => {
              const isPr = g.sessionId === prSession?.sessionId;
              return (
                <div
                  key={g.sessionId}
                  className={isPr ? "flex-1 rounded-t-md bg-accent" : "flex-1 rounded-t-md bg-white/20"}
                  style={{ height: `${Math.max(((g.top - floor) / (max - floor || 1)) * 100, 6)}%` }}
                />
              );
            })}
          </div>
          <div className="flex justify-between pt-2 text-caption text-ink-3">
            <span>{formatDayMonth(series[0].date)}</span>
            <span>{formatDayMonth(series[series.length - 1].date)}</span>
          </div>
        </section>
      ) : null}

      <SectionLabel>History</SectionLabel>
      <ul className={cn(card, "divide-y divide-line px-4")}>
        {groups.map((g) => (
          <li key={g.sessionId} className="flex items-baseline gap-4 py-3">
            <span className="w-14 shrink-0 text-callout font-medium text-ink-2">{formatDayMonth(g.date)}</span>
            <span className="num flex-1 whitespace-pre-wrap text-callout">
              {g.sets.map((l) => formatSet(l.weight_kg, l.reps, unit, timed, l.band)).join("   ")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="px-3 text-center">
      <p className="text-caption font-medium text-ink-2">{label}</p>
      <p className="flex items-baseline justify-center gap-1 pt-1">
        <span className="num text-title1 font-bold">{value}</span>
        {unit ? <span className="text-callout text-ink-2">{unit}</span> : null}
      </p>
    </div>
  );
}
