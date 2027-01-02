"use client";

import { ChevronLeft, Lock, MapPin, Pause, Play, Square } from "@/components/ui/icons";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useNow } from "@/components/training/useNow";
import { BottomBar } from "@/components/ui/BottomBar";
import { Button, IconButton } from "@/components/ui/Button";
import { Chip, Stepper, ToggleRow } from "@/components/ui/controls";
import { Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { toISO } from "@/lib/dates";
import { inHue } from "@/lib/habitLook";
import { haptic } from "@/lib/haptics";
import { formatKm, formatPace, formatRunTime, kmWords, MIN_RUN_M, paceOf, plannedRunsFor, planName } from "@/lib/run";
import {
  coolGps,
  discardRun,
  finishRun,
  movedMs,
  paceNowWords,
  pauseRun,
  resumeRun,
  setRunSettings,
  startRun,
  useTracker,
  warmGps,
  type GpsState,
  type LiveRun,
} from "@/lib/runTracker";
import { useStore } from "@/lib/store";
import { RouteMap } from "./RouteMap";

type Kind = "free" | "distance" | "time";
const KINDS: { value: Kind; label: string }[] = [
  { value: "free", label: "Free run" },
  { value: "distance", label: "Distance" },
  { value: "time", label: "Time" },
];

const GPS_WORDS: Record<GpsState, string> = {
  off: "Finding you",
  waiting: "Finding you",
  ok: "Location ready",
  weak: "Weak signal",
  denied: "Location is off",
  unavailable: "No location here",
};

/** A run from start to finish: what to aim for, the run itself, and the question at the end. */
export function RunScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const { status, data, today, addRun, toast } = useStore();
  const tracker = useTracker();
  const { run } = tracker;
  const { asked } = tracker;

  // Listening starts as soon as the setup screen is up, so Start has somewhere to begin from.
  const ready = asked === true && !run;
  useEffect(() => {
    if (!ready) return;
    warmGps();
    return coolGps;
  }, [ready]);

  if (status === "loading" || !data || !today || asked === null) {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Run" backHref="/running" />
        <div role="status" aria-label="Loading" className="space-y-3">
          <Skeleton className="h-[200px] w-full !rounded-[24px]" />
          <Skeleton className="h-[120px] w-full !rounded-card" />
        </div>
      </Screen>
    );
  }

  if (run) {
    return (
      <Live
        run={run}
        gps={tracker.gps}
        onFinish={() => {
          const done = finishRun();
          if (!done) return;
          const started = new Date(done.startedAt);
          const saved = addRun({
            id: done.id,
            date: toISO(started),
            started_at: started.toISOString(),
            completed_at: new Date().toISOString(),
            name: done.name,
            goal_km: done.goalKm,
            goal_seconds: done.goalSeconds,
            distance_m: done.distanceM,
            duration_s: Math.max(done.durationS, 1),
            paused_s: done.pausedS,
            climb_m: done.climbM,
            splits: done.splits,
            route: done.route,
            plan_id: done.planId,
          });
          haptic("success");
          router.replace(saved ? `/running/summary?id=${saved.id}&new=1` : "/running");
        }}
        onDiscard={() => {
          discardRun();
          haptic("warning");
          toast({ title: "Run discarded" });
          router.replace("/running");
        }}
      />
    );
  }

  if (!asked) {
    return (
      <LocationIntro
        onAllow={() => {
          haptic("light");
          warmGps();
        }}
      />
    );
  }

  const planned = plannedRunsFor(data.runPlans, today);
  const plan = data.runPlans.find((p) => p.id === params.get("plan")) ?? planned[0] ?? null;
  return <Setup key={plan?.id ?? "free"} plan={plan} gps={tracker.gps} fix={tracker.fix} settings={tracker.settings} />;
}

// ── before: location ────────────────────────────────────────────────────

function LocationIntro({ onAllow }: { onAllow: () => void }) {
  const points = [
    ["Only during a run", "RepHold asks where you are from Start to Finish, and at no other time."],
    ["Yours alone", "The route is saved to your account. Groups see the distance and the time, never the route."],
    ["Not needed", "Runs logged by hand count just the same, with no location at all."],
  ];
  return (
    <Screen tabbed={false} className="justify-between">
      <div className="space-y-4">
        <header className="flex items-center pb-2 pt-1">
          <IconButton label="Back" href="/running">
            <ChevronLeft className="size-6" aria-hidden="true" />
          </IconButton>
        </header>
        <div className="grid size-[140px] place-items-center self-center rounded-full bg-accent-dim text-accent mx-auto" aria-hidden="true">
          <MapPin className="size-14" strokeWidth={1.5} />
        </div>
        <h1 className="text-center text-title1 font-bold tracking-[-0.03em]">Your location, only while you run</h1>
        <ul className="space-y-2.5">
          {points.map(([title, body]) => (
            <li key={title} className="rounded-[20px] bg-fill px-4 py-3.5">
              <p className="text-body font-semibold">{title}</p>
              <p className="text-callout text-ink-2">{body}</p>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-2 pt-4">
        <Button variant="primary" size="lg" onClick={onAllow}>
          Allow location
        </Button>
        <Button variant="ghost" href="/running?log=1">
          Log runs by hand instead
        </Button>
      </div>
    </Screen>
  );
}

// ── before: what to aim for ─────────────────────────────────────────────

function Setup({
  plan,
  gps,
  fix,
  settings,
}: {
  plan: { id: string; kind: string; distance_km: number } | null;
  gps: GpsState;
  fix: [number, number] | null;
  settings: { speak: boolean; autoPause: boolean };
}) {
  const [kind, setKind] = useState<Kind>(plan ? "distance" : "free");
  const [km, setKm] = useState(plan ? Number(plan.distance_km) : 5);
  const [minutes, setMinutes] = useState(30);
  const blocked = gps === "denied" || gps === "unavailable";

  const begin = () => {
    haptic("medium");
    const fromPlan = plan && kind === "distance" && km === Number(plan.distance_km);
    startRun({
      name: fromPlan ? planName(plan) : kind === "distance" ? `${kmWords(km)} km run` : kind === "time" ? `${minutes} minute run` : "Run",
      planId: fromPlan ? plan.id : null,
      goalKm: kind === "distance" ? km : null,
      goalSeconds: kind === "time" ? minutes * 60 : null,
    });
  };

  return (
    <Screen tabbed={false} className="pb-[calc(var(--float-bottom)+104px)]">
      <SubHeader title={plan ? planName(plan) : "New run"} backHref="/running" />

      <RouteMap points={[]} height={190}>
        <span className="flex flex-col items-center gap-2">
          <span className="relative grid size-4 place-items-center" aria-hidden="true">
            {fix ? <span className="live-dot absolute inset-0 rounded-full bg-run" /> : null}
            <span className={`size-4 rounded-full border-2 border-ink ${fix ? "bg-run" : "bg-fill-strong"}`} />
          </span>
          <span className="font-semibold text-ink" role="status">
            {GPS_WORDS[gps]}
          </span>
          {blocked ? (
            <span>
              {gps === "denied"
                ? "Allow location for RepHold in your phone's settings to track a run."
                : "This phone isn't giving a location."}{" "}
              <Link href="/running?log=1" className="font-semibold text-ink underline underline-offset-4">
                Log it by hand
              </Link>
            </span>
          ) : gps === "weak" ? (
            <span>Step into the open for a steadier line.</span>
          ) : null}
        </span>
      </RouteMap>

      <div className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6 py-1" role="group" aria-label="What kind of run">
        {KINDS.map((k) => (
          <Chip key={k.value} selected={kind === k.value} onClick={() => setKind(k.value)}>
            {k.label}
          </Chip>
        ))}
      </div>

      {kind === "free" ? (
        <p className="material px-4 py-4 text-callout text-ink-2">No target. Run for as long as you like and finish when you are done.</p>
      ) : (
        <div className="material space-y-1 px-4 py-4">
          <p className="eyebrow">{kind === "distance" ? "Distance" : "Time"}</p>
          {kind === "distance" ? (
            <Stepper label="distance" value={km} onChange={(n) => setKm(Math.round(n * 2) / 2)} min={1} max={60} step={0.5} unit="km" size="lg" />
          ) : (
            <Stepper label="time" value={minutes} onChange={setMinutes} min={5} max={240} step={5} unit="min" size="lg" />
          )}
        </div>
      )}

      <ToggleRow
        label="Spoken update every km"
        hint="Your time and last kilometre, read out"
        checked={settings.speak}
        onChange={(speak) => setRunSettings({ speak })}
      />
      <ToggleRow
        label="Pause when I stop"
        hint="The clock waits at crossings"
        checked={settings.autoPause}
        onChange={(autoPause) => setRunSettings({ autoPause })}
      />
      <p className="px-1 text-caption text-ink-3">Keep RepHold on screen while you run. The screen stays on so the route keeps recording.</p>

      <BottomBar>
        <Button variant="primary" className="flex-1" onClick={begin} disabled={blocked}>
          <Play className="size-5 fill-current" aria-hidden="true" />
          Start run
        </Button>
      </BottomBar>
    </Screen>
  );
}

// ── during ──────────────────────────────────────────────────────────────

function Live({ run, gps, onFinish, onDiscard }: { run: LiveRun; gps: GpsState; onFinish: () => void; onDiscard: () => void }) {
  const running = run.status === "running";
  const now = useNow(running);
  const [asking, setAsking] = useState(false);
  const [locked, setLocked] = useState(false);
  const seconds = Math.floor(movedMs(run, now) / 1000);
  const average = paceOf(run.distanceM, seconds);
  const paused = run.status !== "running";
  const goalShare = run.goalKm
    ? run.distanceM / (run.goalKm * 1000)
    : run.goalSeconds
      ? seconds / run.goalSeconds
      : null;
  const left = run.goalKm
    ? `${formatKm(Math.max(0, run.goalKm * 1000 - run.distanceM))} km to go`
    : run.goalSeconds
      ? `${formatRunTime(Math.max(0, run.goalSeconds - seconds))} to go`
      : null;
  const tooShort = run.distanceM < MIN_RUN_M;

  // One buzz as the target is reached.
  const reached = goalShare !== null && goalShare >= 1;
  const told = useRef(reached);
  useEffect(() => {
    if (reached && !told.current) haptic("success");
    told.current = reached;
  }, [reached]);

  return (
    <Screen tabbed={false} className="pb-[calc(var(--float-bottom)+104px)]">
      <header className="flex min-h-11 items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <p className="eyebrow !text-accent">{run.status === "running" ? "Running" : run.status === "auto" ? "Waiting for you" : "Paused"}</p>
          <h1 className="truncate text-headline font-semibold">{run.name}</h1>
        </div>
        {gps === "off" ? null : (
          <span className="round flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-caption font-semibold text-ink-2" role="status">
            <span className={`size-2 rounded-full ${gps === "ok" ? "bg-run" : "bg-white/30"}`} aria-hidden="true" />
            {gps === "ok" ? "GPS" : GPS_WORDS[gps]}
          </span>
        )}
      </header>

      {paused ? <RouteMap points={run.points} height={170}>The route shows once you have moved.</RouteMap> : null}

      <section className="flex flex-col items-center py-3" aria-label={`${formatKm(run.distanceM)} kilometres`}>
        <span className={`num leading-none tracking-[-0.02em] ${paused ? "text-[4.5rem]" : "text-[7rem]"}`}>{formatKm(run.distanceM)}</span>
        <span className="pt-1 text-callout font-medium text-ink-2">kilometres</span>
      </section>

      {goalShare !== null ? (
        <div className="space-y-1.5" role="group" aria-label={left ?? undefined}>
          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.min(goalShare, 1) * 100}%` }} />
          </div>
          <p className="text-center text-caption font-medium text-ink-2">{reached ? "Target reached" : left}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-2">
        <Figure label="Time" value={formatRunTime(seconds)} />
        <Figure label="Pace now" value={paceNowWords(run)} unit="/km" />
        <Figure label="Average" value={formatPace(average)} unit="/km" />
      </div>

      {run.splits.length > 0 ? (
        <section className="material px-4 py-3" aria-label="Kilometres so far">
          <p className="eyebrow pb-1">Kilometres</p>
          <ul>
            {run.splits
              .map((s, i) => ({ s, km: i + 1 }))
              .reverse()
              .slice(0, 4)
              .map(({ s, km }) => (
                <li key={km} className="flex min-h-9 items-center justify-between text-callout">
                  <span className="text-ink-2">{km} km</span>
                  <span className="num text-[1.0625rem]">{formatPace(s)}</span>
                </li>
              ))}
          </ul>
        </section>
      ) : null}

      <BottomBar>
        {paused ? (
          <>
            <Button variant="fill" className="flex-1" onClick={() => setAsking(true)}>
              <Square className="size-4 fill-current" aria-hidden="true" />
              Finish
            </Button>
            <Button
              variant="primary"
              className="flex-1"
              onClick={() => {
                haptic("medium");
                resumeRun();
              }}
            >
              <Play className="size-5 fill-current" aria-hidden="true" />
              Resume
            </Button>
          </>
        ) : (
          <>
            <IconButton label="Lock the screen" onClick={() => setLocked(true)} className="!size-[52px]">
              <Lock className="size-5" aria-hidden="true" />
            </IconButton>
            <Button
              variant="primary"
              className="flex-1"
              onClick={() => {
                haptic("medium");
                pauseRun();
              }}
            >
              <Pause className="size-5 fill-current" aria-hidden="true" />
              Pause
            </Button>
          </>
        )}
      </BottomBar>

      {locked ? <LockedOver onUnlock={() => setLocked(false)} /> : null}

      <Sheet open={asking} onClose={() => setAsking(false)} title={tooShort ? "Too short to save" : "Finish this run?"}>
        <div className="space-y-4">
          <p className="text-callout text-ink-2">
            {tooShort
              ? "This run hasn't covered 100 metres yet, so there is nothing to keep. Carry on, or discard it."
              : `${formatKm(run.distanceM)} km in ${formatRunTime(seconds)}. It is saved to today and counts towards your streak.`}
          </p>
          <div className="flex flex-col gap-2">
            {tooShort ? null : (
              <Button variant="primary" onClick={onFinish}>
                Finish run
              </Button>
            )}
            <Button
              variant={tooShort ? "primary" : "fill"}
              onClick={() => {
                setAsking(false);
                resumeRun();
              }}
            >
              Keep running
            </Button>
            <Button variant="danger" onClick={onDiscard}>
              Discard this run
            </Button>
          </div>
        </div>
      </Sheet>
    </Screen>
  );
}

function Figure({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="pane flex min-w-0 flex-col items-center !rounded-[22px] !px-2 !py-3.5">
      <span className="num text-[1.75rem] leading-8 tabular-nums">
        {value}
        {unit ? <span className="text-xs font-medium text-ink-2"> {unit}</span> : null}
      </span>
      <span className="pt-0.5 text-xs text-ink-2">{label}</span>
    </div>
  );
}

/** Covers the screen so a pocket or a sleeve can't pause the run. Holding the button lets go. */
function LockedOver({ onUnlock }: { onUnlock: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [holding, setHolding] = useState(false);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  useEffect(() => stop, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-base/40 pb-[calc(var(--float-bottom)+12px)]" style={inHue("run")}>
      <button
        type="button"
        aria-label="Hold to unlock the screen"
        onPointerDown={() => {
          setHolding(true);
          timer.current = setTimeout(() => {
            haptic("light");
            onUnlock();
          }, 900);
        }}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onUnlock();
        }}
        className={`glass flex min-h-[58px] select-none items-center gap-2.5 rounded-full px-6 text-body font-semibold transition-transform duration-700 ${holding ? "scale-110" : ""}`}
      >
        <Lock className="size-5" aria-hidden="true" />
        Hold to unlock
      </button>
    </div>
  );
}
