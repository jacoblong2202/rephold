"use client";

import { Unfold } from "@/components/ui/motion";
import { AnimatePresence } from "framer-motion";
import { CalendarDays, ChevronDown, ChevronRight, History, Trash2, Trophy } from "@/components/ui/icons";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/controls";
import { EmptyState, ErrorState, Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import type { Database, Row } from "@/lib/database.types";
import { formatShort } from "@/lib/dates";
import { useStore } from "@/lib/store";
import { formatNumber, formatSet, formatWeight, fromKg } from "@/lib/units";
import { SessionActions } from "./SessionActions";

type SessionWithSets = Row<"workout_sessions"> & {
  set_logs: Pick<Row<"set_logs">, "exercise_name" | "set_number" | "reps" | "weight_kg" | "band">[];
};
type Record = Database["public"]["Views"]["exercise_records"]["Row"];
type View = "sessions" | "records";
/** How many workouts are fetched at a time. */
const PAGE = 60;

export function HistoryScreen() {
  const params = useSearchParams();
  const initial = params.get("view") === "records" ? "records" : "sessions";
  const fromProgress = params.get("from") === "progress";
  const { supabase, data, unit, exerciseInfo, volumeOf, toast } = useStore();
  const isTimed = (name: string) => exerciseInfo(name)?.timed ?? false;
  const [view, setView] = useState<View>(initial);
  const [sessions, setSessions] = useState<SessionWithSets[] | null>(null);
  const [records, setRecords] = useState<Record[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Whether there may be older workouts than the ones listed, and whether they are on their way.
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // The workout being moved or deleted, and which.
  const [acting, setActing] = useState<{ session: SessionWithSets; action: "move" | "delete" } | null>(null);
  const userId = data?.userId;

  const fetchSessions = useCallback(
    (from: number) =>
      supabase
        .from("workout_sessions")
        .select("*, set_logs(exercise_name, set_number, reps, weight_kg, band)")
        .not("completed_at", "is", null)
        .order("date", { ascending: false })
        // Two workouts on one day keep the same order from page to page.
        .order("completed_at", { ascending: false })
        .range(from, from + PAGE - 1),
    [supabase],
  );

  const fetchHistory = useCallback(async () => {
    const [s, r] = await Promise.all([
      fetchSessions(0),
      supabase.from("exercise_records").select("*").order("exercise_name"),
    ]);
    if (s.error || r.error) return null;
    return { sessions: s.data as SessionWithSets[], records: r.data as Record[] };
  }, [fetchSessions, supabase]);

  const apply = useCallback((result: Awaited<ReturnType<typeof fetchHistory>>) => {
    if (!result) return setFailed(true);
    setSessions(result.sessions);
    setRecords(result.records);
    setMore(result.sessions.length === PAGE);
  }, []);

  const loadMore = async () => {
    if (!sessions || loadingMore) return;
    setLoadingMore(true);
    const next = await fetchSessions(sessions.length);
    setLoadingMore(false);
    if (next.error) return toast({ title: "Couldn't load older workouts. Try again." });
    const older = next.data as SessionWithSets[];
    // One deleted or moved since the list loaded shifts the pages, so nothing is listed twice.
    setSessions((list) => {
      const have = new Set((list ?? []).map((s) => s.id));
      return [...(list ?? []), ...older.filter((s) => !have.has(s.id))];
    });
    setMore(older.length === PAGE);
  };

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void fetchHistory().then((result) => {
      if (live) apply(result);
    });
    return () => {
      live = false;
    };
  }, [userId, fetchHistory, apply]);

  const loading = !failed && (sessions === null || records === null);

  return (
    <Screen tabbed={false}>
      <SubHeader title="History" backHref={fromProgress ? "/progress?open=gym" : "/training"} />
      <Segmented
        label="View"
        value={view}
        onChange={setView}
        options={[
          { value: "sessions", label: "History" },
          { value: "records", label: "Personal records" },
        ]}
      />

      <div className="space-y-3 pt-2">
        {failed ? (
          <ErrorState
            onRetry={() => {
              setFailed(false);
              void fetchHistory().then(apply);
            }}
          />
        ) : null}

        {loading ? (
          <div role="status" aria-label="Loading history" className="space-y-3">
            <Skeleton className="h-[76px] w-full !rounded-card" />
            <Skeleton className="h-[76px] w-full !rounded-card" />
            <Skeleton className="h-[76px] w-full !rounded-card" />
          </div>
        ) : null}

        {!failed && !loading && view === "sessions" ? (
          sessions!.length === 0 ? (
            <EmptyState
              icon={<History className="size-6" aria-hidden="true" />}
              title="Your sessions will show here"
              body="Finish a workout and it lands in your history with every set."
              action={
                <Button href="/training" size="sm">
                  Go to workouts
                </Button>
              }
            />
          ) : (
            <ul className="space-y-3">
              {sessions!.map((s) => {
                const volume = volumeOf(s.set_logs, s.date);
                const expanded = open === s.id;
                const byExercise = new Map<string, typeof s.set_logs>();
                for (const l of s.set_logs) {
                  byExercise.set(l.exercise_name, [...(byExercise.get(l.exercise_name) ?? []), l]);
                }
                return (
                  <li key={s.id} className="material p-1.5">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setOpen(expanded ? null : s.id)}
                      className="pressable flex min-h-[64px] w-full items-center gap-3 rounded-[22px] px-3 text-left active:bg-fill"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-headline font-semibold">{s.workout_name}</span>
                        <span className="block text-callout text-ink-2">
                          {formatShort(s.date)} · {s.set_logs.length} sets
                          {volume > 0 ? ` · ${Math.round(fromKg(volume, unit)).toLocaleString("en-GB")} ${unit}` : ""}
                        </span>
                      </span>
                      <ChevronDown
                        className={cn(
                          "size-5 shrink-0 text-ink-3 transition-transform duration-300 ease-out-quint",
                          expanded && "rotate-180",
                        )}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {expanded ? (
                        <Unfold key="sets">
                          <dl className="space-y-2.5 border-t border-line px-3 pb-3 pt-3">
                            {[...byExercise.entries()].map(([name, sets]) => (
                              <div key={name}>
                                <dt className="text-callout font-semibold">{name}</dt>
                                <dd className="num whitespace-pre-wrap text-callout text-ink-2">
                                  {[...sets]
                                    .sort((a, b) => a.set_number - b.set_number)
                                    .map((l) => formatSet(l.weight_kg, l.reps, unit, isTimed(name), l.band))
                                    .join("   ")}
                                </dd>
                              </div>
                            ))}
                          </dl>
                          <div className="flex gap-2 border-t border-line px-2 pb-1.5 pt-2.5">
                            <Button size="sm" className="min-w-0 flex-1" href={`/training/session?id=${s.id}`}>
                              Open
                            </Button>
                            <Button
                              size="sm"
                              className="min-w-0 flex-1"
                              onClick={() => setActing({ session: s, action: "move" })}
                            >
                              <CalendarDays className="size-4" aria-hidden="true" />
                              Move
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              className="min-w-0 flex-1"
                              onClick={() => setActing({ session: s, action: "delete" })}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                              Delete
                            </Button>
                          </div>
                        </Unfold>
                      ) : null}
                    </AnimatePresence>
                  </li>
                );
              })}
              {more ? (
                <li>
                  <Button className="w-full" onClick={() => void loadMore()} loading={loadingMore}>
                    Show older workouts
                  </Button>
                </li>
              ) : null}
            </ul>
          )
        ) : null}

        {!failed && !loading && view === "records" ? (
          records!.length === 0 ? (
            <EmptyState
              icon={<Trophy className="size-6" aria-hidden="true" />}
              title="No records yet"
              body="Log your first sets and your best lifts show up here."
            />
          ) : (
            <ul className="material p-1.5">
              {records!.map((r) => (
                <li key={r.exercise_name}>
                  <Link
                    href={`/training/exercise?name=${encodeURIComponent(r.exercise_name ?? "")}`}
                    className="pressable flex min-h-[64px] items-center gap-3 rounded-[22px] px-3.5 active:bg-fill"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-semibold">{r.exercise_name}</span>
                      <span className="block text-caption text-ink-3">
                        {isTimed(r.exercise_name ?? "")
                          ? "Timed · "
                          : Number(r.max_weight_kg ?? 0) > 0
                            ? `Est. 1RM ${formatWeight(r.best_est_1rm_kg ?? 0, unit)} · `
                            : "Bodyweight · "}
                        {r.total_sets} sets
                      </span>
                    </span>
                    {Number(r.max_weight_kg ?? 0) > 0 ? (
                      <>
                        <span className="num text-title2 font-bold">
                          {formatNumber(fromKg(r.max_weight_kg ?? 0, unit))}
                        </span>
                        <span className="-ml-2 text-callout text-ink-2">{unit}</span>
                      </>
                    ) : (
                      <>
                        <span className="num text-title2 font-bold">{r.max_reps ?? 0}</span>
                        <span className="-ml-2 text-callout text-ink-2">
                          {isTimed(r.exercise_name ?? "") ? "s" : "reps"}
                        </span>
                      </>
                    )}
                    <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </div>

      <SessionActions
        session={acting ? sessionRow(acting.session) : null}
        sets={acting?.session.set_logs.length ?? 0}
        action={acting?.action ?? null}
        onClose={() => setActing(null)}
        onMoved={(date, id) => {
          // Newest first, as the list came.
          setSessions((list) =>
            list
              ? list.map((x) => (x.id === id ? { ...x, date } : x)).sort((a, b) => b.date.localeCompare(a.date))
              : list,
          );
        }}
        onDeleted={() => {
          const id = acting?.session.id;
          setSessions((list) => (list ? list.filter((x) => x.id !== id) : list));
          // Its sets may have held a record, so the records are read again.
          void fetchHistory().then((result) => {
            if (result) setRecords(result.records);
          });
        }}
      />
    </Screen>
  );
}

/** The workout itself, without the sets read alongside it. */
function sessionRow(session: SessionWithSets): Row<"workout_sessions"> {
  const row: Partial<SessionWithSets> = { ...session };
  delete row.set_logs;
  return row as Row<"workout_sessions">;
}
