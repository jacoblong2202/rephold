"use client";

import { CalendarDays, Check, Ellipsis, Trash2, Trophy } from "@/components/ui/icons";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { Button, IconButton } from "@/components/ui/Button";
import { Chip } from "@/components/ui/controls";
import { EmptyState, ErrorState, Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { formatLong, formatShort, formatTime } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import {
  caloriesBurned,
  EFFORTS,
  formatHours,
  formatKm,
  formatPace,
  formatRunTime,
  paceOf,
  recordsIn,
  routeOf,
  splitsOf,
  weekRuns,
  type Point,
  type Run,
} from "@/lib/run";
import { useStore } from "@/lib/store";
import { RouteMap } from "./RouteMap";

/** One run in full: right after finishing it, or opened later from the list. */
export function RunSummary() {
  const params = useSearchParams();
  const router = useRouter();
  const { status, data, today, supabase, reload, updateRun, deleteRun, toast } = useStore();
  const id = params.get("id");
  const fresh = params.has("new");
  const run = data?.runs.find((r) => r.id === id);
  const [menu, setMenu] = useState<"menu" | "move" | "delete" | null>(null);
  // The line is not loaded with the list of runs, so it is fetched when a run is opened.
  const [fetched, setFetched] = useState<{ id: string; points: Point[] } | null>(null);
  const known = run?.route;
  const needsRoute = Boolean(run) && run?.source === "gps" && known === undefined && fetched?.id !== id;
  useEffect(() => {
    if (!needsRoute || !id) return;
    let live = true;
    void supabase
      .from("runs")
      .select("route")
      .eq("id", id)
      .maybeSingle()
      .then((res) => {
        if (live) setFetched({ id, points: routeOf(res.data?.route) });
      });
    return () => {
      live = false;
    };
  }, [needsRoute, id, supabase]);

  if (status === "error") {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Run" backHref="/running" />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }
  if (status === "loading" || !data || !today) {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Run" backHref="/running" />
        <div role="status" aria-label="Loading the run" className="space-y-3">
          <Skeleton className="h-[150px] w-full !rounded-hero" />
          <Skeleton className="h-[200px] w-full !rounded-[24px]" />
        </div>
      </Screen>
    );
  }
  if (!run) {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Run" backHref="/running" />
        <EmptyState title="This run isn't here" body="It may have been deleted." action={<Button href="/running">Back to Running</Button>} />
      </Screen>
    );
  }

  const points = known ?? (fetched?.id === id ? fetched.points : []);
  const splits = splitsOf(run);
  const fastest = splits.length > 0 ? Math.min(...splits) : null;
  const records = recordsIn(run, data.runs);
  const bodyKg = data.bodyWeights.at(-1)?.weight_kg;
  const kcal = caloriesBurned(run.distance_m, bodyKg ? Number(bodyKg) : null);
  const week = weekRuns(data.runs, data.runPlans, today);
  const goalKm = data.profile.run_goal_km === null ? null : Number(data.profile.run_goal_km);
  const stats: [string, string, string?][] = [
    ["Time", formatRunTime(run.duration_s)],
    ["Average pace", formatPace(paceOf(run.distance_m, run.duration_s)), "/km"],
    ...(fastest !== null ? ([["Best km", formatPace(fastest), "/km"]] as [string, string, string][]) : []),
    ...(run.climb_m ? ([["Climbed", String(run.climb_m), "m"]] as [string, string, string][]) : []),
    ...(kcal !== null ? ([["Estimated", String(kcal), "kcal"]] as [string, string, string][]) : []),
    ...(run.paused_s >= 10 ? ([["Paused", formatRunTime(run.paused_s)]] as [string, string][]) : []),
  ];

  return (
    <Screen tabbed={false} className="pb-[calc(var(--float-bottom)+104px)]">
      <SubHeader
        title={run.date === today ? "Today" : formatLong(run.date)}
        backHref="/running"
        trailing={
          <IconButton label="More: move or delete this run" onClick={() => setMenu("menu")}>
            <Ellipsis className="size-5" aria-hidden="true" />
          </IconButton>
        }
      />

      <section className="material flex flex-col items-center !rounded-hero px-5 pb-6 pt-7">
        <p className="eyebrow !text-accent">{run.name}</p>
        <p className="num hero-in pt-2 text-[5.5rem] leading-[4.75rem]" aria-label={`${formatKm(run.distance_m)} kilometres`}>
          {formatKm(run.distance_m)}
        </p>
        <p className="pt-2 text-callout text-ink-2">
          kilometres · {run.source === "manual" ? (run.treadmill ? "treadmill, logged by hand" : "logged by hand") : formatTime(run.started_at)}
        </p>
      </section>

      <div className="grid grid-cols-3 gap-2">
        {stats.map(([label, value, unit]) => (
          <div key={label} className="pane min-w-0 !rounded-[20px] !px-3 !py-3">
            <p className="num truncate text-[1.375rem] leading-7">
              {value}
              {unit ? <span className="text-xs font-medium text-ink-2"> {unit}</span> : null}
            </p>
            <p className="truncate text-xs text-ink-2">{label}</p>
          </div>
        ))}
      </div>

      {records.map((r) => (
        <section key={r.km} className="flex items-center gap-3 rounded-[22px] border border-record/40 bg-record-dim px-4 py-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-record text-on-hue" aria-hidden="true">
            <Trophy className="size-5" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <p className="text-body font-semibold">
              Fastest {r.km} km: {formatRunTime(r.seconds)}
            </p>
            <p className="truncate text-callout text-ink-2">
              {formatRunTime(r.beatBy)} quicker than {formatShort(r.previousDate)}
            </p>
          </div>
        </section>
      ))}

      {run.source === "gps" ? (
        <RouteMap points={points} height={210}>
          {needsRoute ? "Loading the route" : "No route was recorded for this run."}
        </RouteMap>
      ) : (
        <p className="px-1 text-caption text-ink-3">No route is saved with a run logged by hand. It counts the same.</p>
      )}

      {splits.length > 0 ? (
        <section className="material space-y-1 px-4 py-4" aria-label="Each kilometre">
          <h2 className="pb-1 text-headline font-semibold">Each kilometre</h2>
          <ul className="space-y-1.5">
            {splits.map((s, i) => {
              const best = s === fastest && splits.length > 1;
              return (
                <li key={i} className="flex items-center gap-3 text-callout">
                  <span className="w-5 shrink-0 text-ink-2">{i + 1}</span>
                  <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                    <span
                      className={`block h-full rounded-full ${best ? "bg-record" : "bg-accent"}`}
                      style={{ width: `${Math.max(12, ((fastest ?? s) / s) ** 2 * 100)}%` }}
                    />
                  </span>
                  <span className={`num w-12 shrink-0 text-right text-[1.0625rem] ${best ? "text-record" : ""}`}>{formatPace(s)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {fresh ? (
        <section className="material flex items-center gap-3 px-4 py-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-hue" aria-hidden="true">
            <Check className="size-5" strokeWidth={2.6} />
          </span>
          <div className="min-w-0">
            <p className="text-body font-semibold">{run.date === today ? "Today counts" : `${formatShort(run.date)} counts`}</p>
            <p className="truncate text-callout text-ink-2">
              {formatKm(week.distanceM, 1)} km this week{goalKm ? ` of ${goalKm}` : ""} · {formatHours(week.seconds)}
            </p>
          </div>
        </section>
      ) : null}

      <section className="space-y-2 pt-1">
        <h2 className="px-1 text-headline font-semibold">How did it feel?</h2>
        <div className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6" role="group" aria-label="How the run felt">
          {EFFORTS.map((label, i) => (
            <Chip key={label} selected={run.effort === i + 1} onClick={() => void updateRun(run, { effort: run.effort === i + 1 ? null : i + 1 })}>
              {label}
            </Chip>
          ))}
        </div>
        <Note key={run.id} run={run} onSave={(note) => void updateRun(run, { note })} />
      </section>

      <BottomBar>
        <Button variant="primary" className="flex-1" href={fresh ? "/" : "/running"}>
          Done
        </Button>
      </BottomBar>

      <Sheet open={menu === "menu"} onClose={() => setMenu(null)} title={run.name}>
        <div className="flex flex-col gap-2">
          <Button variant="fill" onClick={() => setMenu("move")}>
            <CalendarDays className="size-5" aria-hidden="true" />
            Move to another day
          </Button>
          <Button variant="danger" onClick={() => setMenu("delete")}>
            <Trash2 className="size-5" aria-hidden="true" />
            Delete this run
          </Button>
        </div>
      </Sheet>

      <Sheet open={menu === "move"} onClose={() => setMenu(null)} title="Move this run">
        <MoveRun
          key={run.date}
          run={run}
          today={today}
          onMove={async (date) => {
            setMenu(null);
            if (await updateRun(run, { date })) {
              haptic("light");
              toast({ title: `Run moved to ${formatShort(date)}` });
            }
          }}
        />
      </Sheet>

      <Sheet open={menu === "delete"} onClose={() => setMenu(null)} title="Delete this run?">
        <div className="space-y-4">
          <p className="text-callout text-ink-2">
            {formatKm(run.distance_m)} km on {formatShort(run.date)}, with its route and times. This can&apos;t be undone.
          </p>
          <div className="flex flex-col gap-2">
            <Button
              variant="danger"
              onClick={async () => {
                setMenu(null);
                router.replace("/running");
                if (await deleteRun(run)) toast({ title: "Run deleted" });
              }}
            >
              Delete run
            </Button>
            <Button variant="ghost" onClick={() => setMenu(null)}>
              Keep it
            </Button>
          </div>
        </div>
      </Sheet>
    </Screen>
  );
}

function Note({ run, onSave }: { run: Run; onSave: (note: string | null) => void }) {
  const [text, setText] = useState(run.note ?? "");
  return (
    <textarea
      aria-label="A note about this run"
      placeholder="Add a note"
      rows={2}
      maxLength={280}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const next = text.trim() || null;
        if (next !== (run.note ?? null)) onSave(next);
      }}
      className="w-full resize-none rounded-control border border-line bg-fill px-4 py-3 text-body placeholder:text-ink-3 focus:border-accent focus:outline-none"
    />
  );
}

function MoveRun({ run, today, onMove }: { run: Run; today: string; onMove: (date: string) => void }) {
  const [date, setDate] = useState(run.date);
  const ok = date !== "" && date <= today && date !== run.date;
  return (
    <div className="space-y-4">
      <p className="text-callout text-ink-2">Logged on {formatShort(run.date)}. Both days are counted again.</p>
      <input
        type="date"
        aria-label="The day of the run"
        value={date}
        max={today}
        onChange={(e) => setDate(e.target.value)}
        className="min-h-12 w-full rounded-control border border-line bg-fill px-4 text-body focus:border-accent focus:outline-none"
      />
      <Button variant="primary" className="w-full" disabled={!ok} onClick={() => onMove(date)}>
        Move
      </Button>
    </div>
  );
}
