"use client";

import { RollingNumber } from "@/components/ui/motion";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpDown,
  CalendarDays,
  Check,
  ChevronRight,
  Minus,
  MoreHorizontal,
  Play,
  Plus,
  Square,
  Timer,
  Trash2,
} from "@/components/ui/icons";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { Button, IconButton } from "@/components/ui/Button";
import { FlameMark } from "@/components/ui/FlameMark";
import { ErrorState, Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import type { Json, Row } from "@/lib/database.types";
import { formatShort } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import { DEFAULT_REST, formatRest, parsePlan, planFromWorkout, type PlanItem } from "@/lib/plan";
import { MUSCLE_GROUP } from "@/lib/exercises";
import {
  fetchPreviousSets,
  fetchRepsAt,
  keepSession,
  keptHistory,
  localSession,
  sessionIsWaiting,
} from "@/lib/sessionCache";
import { holdDayMoment } from "@/lib/moments";
import {
  findRecord,
  findRecords,
  formatClock,
  keyOf,
  lastTimeSets,
  recordLabel,
  sessionSeconds,
  type Bests,
} from "@/lib/session";
import { useStore } from "@/lib/store";
import { BAND_MAX, bandLabel, formatNumber, formatSet, formatWeight, fromKg, toKg, WEIGHT_STEP } from "@/lib/units";
import { uuid } from "@/lib/uuid";
import { ExerciseHistory } from "./ExerciseHistory";
import { ExerciseLibrary } from "./ExerciseLibrary";
import { ExerciseOptions, ReorderExercises } from "./ExerciseSheets";
import { SessionActions } from "./SessionActions";
import { SessionSummary, sessionStats, type Tally } from "./SessionSummary";
import { SetRow } from "./SetRow";
import { useHoldTimer } from "./useHoldTimer";
import { useNow } from "./useNow";
import { useRestTimer } from "./useRestTimer";
import { AfterWorkout } from "./AfterWorkout";
import { WorkoutComplete } from "./WorkoutComplete";

type SetLog = Row<"set_logs">;
type Draft = { weight: string; reps: string; band: number | null };
type SheetState =
  | { kind: "options"; name: string }
  | { kind: "add" }
  | { kind: "swap"; name: string }
  | { kind: "history"; name: string }
  | { kind: "reorder" }
  | { kind: "finish" }
  | null;
type Loaded =
  | { phase: "error" | "missing" }
  | {
      phase: "ready";
      session: Row<"workout_sessions">;
      logs: SetLog[];
      previous: Map<string, SetLog[]>;
      bests: Map<string, Bests>;
    };

/** How long to wait for the server before opening a workout from this phone. */
const SLOW_MS = 3000;

const ROW = "grid grid-cols-[20px_44px_minmax(0,1fr)_44px_56px_44px] items-center gap-1.5";
const FIELD =
  "num h-11 w-full min-w-0 rounded-control border border-line bg-fill text-center text-headline font-bold placeholder:font-semibold placeholder:text-ink-3 focus:border-accent focus:outline-none";
const PAST_ROW = "pressable flex min-h-14 w-full items-center gap-3 rounded-tile px-2 text-left active:bg-fill";
const STEP_BUTTON = "pressable grid size-11 place-items-center rounded-full bg-fill-strong text-ink";

const parseReps = (s: string) => {
  const n = Number(s);
  return s.trim() !== "" && Number.isInteger(n) && n >= 0 && n <= 1000 ? n : null;
};

export function SessionScreen() {
  const id = useSearchParams().get("id");
  const router = useRouter();
  const {
    status,
    data,
    supabase,
    toast,
    unit,
    exerciseInfo,
    volumeOf,
    completeSession,
    discardSession,
    updateExerciseDefaults,
    save,
    sync,
  } = useStore();
  const isTimed = (name: string) => exerciseInfo(name)?.timed ?? false;
  /** A band exercise logged without weight records which band was used instead. */
  const usesBand = (p: PlanItem) => p.bodyweight && exerciseInfo(p.name)?.equipment === "band";

  const [session, setSession] = useState<Row<"workout_sessions"> | null>(null);
  const [logs, setLogs] = useState<Map<string, SetLog>>(new Map());
  const [previous, setPrevious] = useState<Map<string, SetLog[]>>(new Map());
  const [bests, setBests] = useState<Map<string, Bests>>(new Map());
  const [storedPlan, setStoredPlan] = useState<PlanItem[] | null>(null);
  const [drafts, setDrafts] = useState<Map<string, Draft>>(new Map());
  const [phase, setPhase] = useState<"loading" | "ready" | "error" | "missing">("loading");
  const [finishing, setFinishing] = useState(false);
  const [justFinished, setJustFinished] = useState(false);
  // The tally that plays over the summary straight after finishing.
  // How far the count-up has got, straight after finishing. Null when there isn't one.
  const [tally, setTally] = useState<Tally | null>(null);
  // Moving or deleting a workout that is already finished.
  const [past, setPast] = useState<"menu" | "move" | "delete" | null>(null);
  // The one set slid part-way, showing its Remove button.
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // This screen is kept, hidden, after it is left. The next session shouldn't open already asking.
  useEffect(() => () => setConfirmDiscard(false), []);
  const [sheet, setSheet] = useState<SheetState>(null);
  const timer = useRestTimer(id);
  const hold = useHoldTimer();

  // Finishing may also be what makes the day count. That moment waits until this screen is left.
  useEffect(() => () => holdDayMoment(false), []);

  // Taps can land faster than renders, so handlers read the latest logs from here.
  const logsRef = useRef(logs);
  const commitLogs = (next: Map<string, SetLog>) => {
    logsRef.current = next;
    setLogs(next);
  };

  const userId = data?.userId;

  // The row the app already has, for opening a workout the server can't be asked about.
  const knownRef = useRef(data?.sessions);
  useEffect(() => {
    knownRef.current = data?.sessions;
  }, [data?.sessions]);

  /** The workout as this phone has it. Null when there isn't enough to show. */
  const fromPhone = useCallback((): Loaded | null => {
    if (!id) return null;
    const copy = localSession(
      id,
      knownRef.current?.find((s) => s.id === id),
    );
    return copy ? { phase: "ready", ...copy } : null;
  }, [id]);

  const fetchFresh = useCallback(async (): Promise<Loaded> => {
    if (!id) return { phase: "missing" };
    // Sets logged without signal go up first, so the server's copy includes them.
    await sync();
    const [sessionRes, logsRes, bestsRes] = await Promise.all([
      supabase.from("workout_sessions").select("*").eq("id", id).maybeSingle(),
      supabase.from("set_logs").select("*").eq("session_id", id).order("set_number"),
      supabase.rpc("exercise_bests_before", { p_session: id }),
    ]);
    if (sessionRes.error || logsRes.error) return fromPhone() ?? { phase: "error" };
    const sessionRow = sessionRes.data;
    // Started with no signal and not sent yet: the server hasn't heard of it.
    if (!sessionRow) return (sessionIsWaiting(id) ? fromPhone() : null) ?? { phase: "missing" };

    const workout = data?.workouts.find((w) => w.id === sessionRow.workout_id);
    const planned = parsePlan(sessionRow.plan) ?? planFromWorkout(workout);
    const names = [...new Set([...planned.map((p) => p.name), ...logsRes.data.map((l) => l.exercise_name)])];

    const [previousSets, repsAt] = await Promise.all([
      fetchPreviousSets(supabase, names, sessionRow.started_at, id),
      fetchRepsAt(supabase, names, sessionRow.started_at, id),
    ]);
    return {
      phase: "ready",
      session: sessionRow,
      logs: logsRes.data,
      previous: previousSets ?? keptHistory().previous,
      // Records are a bonus: if this lookup fails the session still works.
      bests: new Map(
        (bestsRes.data ?? []).map((b): [string, Bests] => [
          b.exercise_name,
          {
            maxWeight: Number(b.max_weight_kg),
            best1rm: Number(b.best_est_1rm_kg),
            maxReps: b.max_reps,
            // With the reps done at each weight, a record is more reps at a weight, not only more weight.
            ...(repsAt ? { repsAt: repsAt.get(b.exercise_name) ?? [] } : {}),
          },
        ]),
      ),
    };
    // `data.workouts` is read once on load; later edits don't need to refetch logs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, userId, supabase, fromPhone, sync]);

  /** The server's copy, or this phone's when the server is slow to answer. */
  const fetchSession = useCallback(async (): Promise<Loaded> => {
    const fresh = fetchFresh();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const slow = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), SLOW_MS);
    });
    const first = await Promise.race([fresh, slow]);
    clearTimeout(timer);
    // Once the phone's copy is on screen a late answer is left alone: sets may have been logged since.
    return first ?? fromPhone() ?? fresh;
  }, [fetchFresh, fromPhone]);

  const apply = useCallback((result: Loaded) => {
    if (result.phase !== "ready") return setPhase(result.phase);
    const map = new Map(result.logs.map((l) => [keyOf(l.exercise_name, l.set_number), l]));
    logsRef.current = map;
    setSession(result.session);
    setStoredPlan(parsePlan(result.session.plan));
    setLogs(map);
    setPrevious(result.previous);
    setBests(result.bests);
    setPhase("ready");
  }, []);

  const load = useCallback(() => fetchSession().then(apply), [fetchSession, apply]);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void fetchSession().then((result) => {
      if (live) apply(result);
    });
    return () => {
      live = false;
    };
  }, [userId, fetchSession, apply]);

  // Kept on the phone as it changes, so a workout under way opens with no signal.
  useEffect(() => {
    if (phase !== "ready" || !session || session.id !== id) return;
    if (session.completed_at && !justFinished) return;
    keepSession({
      session: storedPlan ? { ...session, plan: storedPlan as unknown as Json } : session,
      logs: [...logs.values()],
      previous,
      bests,
    });
  }, [phase, session, id, justFinished, storedPlan, logs, previous, bests]);

  // The session's own list if it has one, else the workout's. Anything logged
  // that isn't in either (an old session whose workout changed) is kept at the end.
  const workout = data?.workouts.find((w) => w.id === session?.workout_id);
  const plan: PlanItem[] = useMemo(() => {
    const base = storedPlan ?? planFromWorkout(workout);
    const names = new Set(base.map((p) => p.name));
    const orphans = [...new Set([...logs.values()].map((l) => l.exercise_name))]
      .filter((n) => !names.has(n))
      .map((name) => ({ name, target_sets: 0, target_reps: 0, rest_seconds: DEFAULT_REST, bodyweight: false }));
    return [...base, ...orphans];
  }, [storedPlan, workout, logs]);

  const setsOf = (name: string, from: Map<string, SetLog> = logs) =>
    [...from.values()].filter((l) => l.exercise_name === name);

  const rowsFor = (p: PlanItem) => {
    const loggedMax = Math.max(0, ...setsOf(p.name).map((l) => l.set_number));
    return Math.max(p.rows ?? p.target_sets, loggedMax, 1);
  };

  const show = (kg: number) => formatNumber(fromKg(kg, unit));

  /** What the user has actually entered for a row: an unsaved edit, else the logged set. */
  const entered = (p: PlanItem, set: number): Draft | null => {
    const key = keyOf(p.name, set);
    const log = logs.get(key);
    return drafts.get(key) ?? (log ? { weight: show(log.weight_kg), reps: String(log.reps), band: log.band } : null);
  };

  /**
   * What a row shows before it's touched. Weight (or band) follows the set above once
   * that has been entered today, else last time's, else stays blank: a first-time
   * exercise never pre-fills 0.
   */
  const defaultsFor = (p: PlanItem, set: number): Draft => {
    const prev = previous.get(p.name);
    const match = prev?.find((l) => l.set_number === set) ?? prev?.[prev.length - 1];
    let carried = "";
    let band: number | null = null;
    for (let above = set - 1; above >= 1; above--) {
      const row = entered(p, above);
      carried ||= row?.weight ?? "";
      band ??= row?.band ?? null;
    }
    const last = match && Number(match.weight_kg) > 0 ? show(match.weight_kg) : "";
    return {
      weight: carried || last,
      reps: String(match?.reps ?? (p.target_reps || (isTimed(p.name) ? 30 : 10))),
      band: band ?? match?.band ?? null,
    };
  };

  const valueFor = (p: PlanItem, set: number): Draft => entered(p, set) ?? defaultsFor(p, set);

  const fail = () => {
    haptic("error");
    toast({ title: "Couldn't save that. Try it again." });
    void load();
  };

  const done = Boolean(session?.completed_at);

  async function logSet(p: PlanItem, set: number, override: Partial<Draft> = {}) {
    if (!session || !userId) return;
    const key = keyOf(p.name, set);
    const value = { ...valueFor(p, set), ...override };
    const typed = Number(value.weight.replace(",", "."));
    const validWeight = value.weight.trim() !== "" && Number.isFinite(typed) && typed >= 0 && typed <= 9999;
    const reps = parseReps(value.reps);
    if (!p.bodyweight && !validWeight) {
      haptic("warning");
      toast({ title: "Enter the weight first." });
      document.getElementById(`weight-${key}`)?.focus();
      return;
    }
    const timed = isTimed(p.name);
    if (reps === null) {
      haptic("warning");
      toast({ title: timed ? "Enter the seconds first." : "Enter the reps first." });
      document.getElementById(`reps-${key}`)?.focus();
      return;
    }

    const current = logsRef.current;
    const existing = current.get(key);
    const row: SetLog = {
      id: existing?.id ?? uuid(),
      session_id: session.id,
      user_id: userId,
      exercise_name: p.name,
      set_number: set,
      reps,
      weight_kg: p.bodyweight ? 0 : toKg(typed, unit),
      band: usesBand(p) ? value.band : null,
      created_at: existing?.created_at ?? new Date().toISOString(),
    };
    // Ticking a row by hand while its stopwatch runs keeps the typed number.
    if (hold.active === key) hold.cancel();
    const next = new Map(current).set(key, row);
    const before = findRecords(setsOf(p.name, current), bests.get(p.name), timed).get(set);
    const after = findRecords(setsOf(p.name, next), bests.get(p.name), timed).get(set);
    commitLogs(next);
    setDrafts((m) => {
      const copy = new Map(m);
      copy.delete(key);
      return copy;
    });

    // Each set that beats everything before it gets its moment, not only the first.
    const newRecord = after && before !== after;
    if (newRecord) {
      haptic("success");
      toast({
        title:
          after === "reps"
            ? `New record: ${p.name}, ${reps} ${timed ? "s" : "reps"}`
            : `New record: ${p.name}, ${after === "weight" ? formatWeight(row.weight_kg, unit) : formatSet(row.weight_kg, reps, unit)}`,
      });
    } else if (!existing) {
      haptic("medium");
    }
    if (!existing && !done) timer.start(p.rest_seconds, p.name);

    // With no signal the set waits on the phone and is sent when there is one.
    const ok = await save(
      { table: "set_logs", kind: "upsert", row, onConflict: "session_id,exercise_name,set_number" },
      { recompute: false, quiet: true },
    );
    if (!ok) fail();
  }

  async function unlogSet(p: PlanItem, set: number) {
    const key = keyOf(p.name, set);
    const existing = logsRef.current.get(key);
    if (!existing) return;
    haptic("light");
    const next = new Map(logsRef.current);
    next.delete(key);
    commitLogs(next);
    const ok = await save(
      { table: "set_logs", kind: "delete", match: { id: existing.id } },
      { recompute: false, quiet: true },
    );
    if (!ok) fail();
  }

  /**
   * Takes a set out of an exercise. The sets after it move up a number, so the list never
   * has a gap, and what was typed into rows not yet ticked moves with them.
   */
  async function removeSet(p: PlanItem, set: number) {
    const rows = rowsFor(p);
    const current = logsRef.current;
    const removed = current.get(keyOf(p.name, set));
    setOpenRow(null);
    // The only row stays: an exercise with no sets is removed from its own menu.
    if (rows <= 1 && !removed) return;
    if (hold.active?.startsWith(`${p.name}#`)) hold.cancel();
    haptic("light");

    const next = new Map(current);
    next.delete(keyOf(p.name, set));
    const moved: SetLog[] = [];
    for (let n = set + 1; n <= rows; n++) {
      const log = current.get(keyOf(p.name, n));
      if (!log) continue;
      const up = { ...log, set_number: n - 1 };
      next.delete(keyOf(p.name, n));
      next.set(keyOf(p.name, n - 1), up);
      moved.push(up);
    }
    commitLogs(next);
    setDrafts((m) => {
      const copy = new Map(m);
      copy.delete(keyOf(p.name, set));
      for (let n = set + 1; n <= rows; n++) {
        const draft = m.get(keyOf(p.name, n));
        copy.delete(keyOf(p.name, n));
        if (draft) copy.set(keyOf(p.name, n - 1), draft);
      }
      return copy;
    });
    if (rows > 1) void savePlan(editable().map((x) => (x.name === p.name ? { ...x, rows: rows - 1 } : x)));

    // In order: the gap is made first, then each later set steps down into it.
    const quiet = { recompute: false, quiet: true };
    let ok = true;
    if (removed) ok = await save({ table: "set_logs", kind: "delete", match: { id: removed.id } }, quiet);
    for (const log of moved) {
      if (!ok) break;
      ok = await save(
        { table: "set_logs", kind: "update", patch: { set_number: log.set_number }, match: { id: log.id } },
        quiet,
      );
    }
    if (!ok) fail();
  }

  const setDraft = (p: PlanItem, set: number, change: Partial<Draft>) => {
    const key = keyOf(p.name, set);
    setDrafts((m) => new Map(m).set(key, { ...valueFor(p, set), ...change }));
  };

  /** Editing a set that's already logged saves when the field loses focus. */
  const commitEdit = (p: PlanItem, set: number) => {
    const key = keyOf(p.name, set);
    if (logs.has(key) && drafts.has(key)) void logSet(p, set);
  };

  const nudge = (p: PlanItem, set: number, direction: 1 | -1) => {
    const current = Number(valueFor(p, set).weight.replace(",", ".")) || 0;
    const weight = formatNumber(Math.max(0, current + direction * WEIGHT_STEP[unit]));
    haptic("selection");
    if (logs.has(keyOf(p.name, set))) void logSet(p, set, { weight });
    else setDraft(p, set, { weight });
  };

  const nudgeBand = (p: PlanItem, set: number, direction: 1 | -1) => {
    const current = valueFor(p, set).band;
    // The first tap lands in the middle of the range rather than at an end.
    const band = current === null ? (direction === 1 ? 3 : 2) : Math.min(BAND_MAX, Math.max(1, current + direction));
    if (band === current) return;
    haptic("selection");
    if (logs.has(keyOf(p.name, set))) void logSet(p, set, { band });
    else setDraft(p, set, { band });
  };

  const startHold = (p: PlanItem, set: number) => {
    // Starting a hold means the rest is over.
    timer.skip();
    hold.start(keyOf(p.name, set), parseReps(valueFor(p, set).reps) ?? p.target_reps);
  };

  /** Stopping logs the set with the seconds held. A stop during the lead-in just cancels. */
  const stopHold = (p: PlanItem, set: number) => {
    const seconds = hold.stop();
    if (seconds >= 1) void logSet(p, set, { reps: String(seconds) });
  };

  // ── the session's own exercise list ──────────────────────────────────
  async function savePlan(next: PlanItem[]) {
    if (!session) return;
    setStoredPlan(next);
    const ok = await save(
      {
        table: "workout_sessions",
        kind: "update",
        patch: { plan: next as unknown as Json },
        match: { id: session.id },
      },
      { recompute: false, quiet: true },
    );
    if (!ok) fail();
  }

  /** The list to edit: orphans from old sessions are dropped in, so they persist too. */
  const editable = () => plan.map((p) => ({ ...p, target_sets: Math.max(p.target_sets, 1) }));

  const patchItem = (name: string, patch: Partial<PlanItem>) => {
    void savePlan(editable().map((p) => (p.name === name ? { ...p, ...patch } : p)));
    // Remember it on the workout too, so next week starts the same way.
    if (session?.workout_id && (patch.rest_seconds !== undefined || patch.bodyweight !== undefined)) {
      updateExerciseDefaults(session.workout_id, name, {
        ...(patch.rest_seconds !== undefined ? { rest_seconds: patch.rest_seconds } : {}),
        ...(patch.bodyweight !== undefined ? { bodyweight: patch.bodyweight } : {}),
      });
    }
  };

  /** A new entry, copying targets from the user's own workouts when the exercise is in one. */
  const newItem = (name: string, like?: PlanItem): PlanItem => {
    const lower = name.toLowerCase();
    const own = (data?.workouts ?? []).flatMap((w) => w.exercises).find((e) => e.name.toLowerCase() === lower);
    const found = exerciseInfo(name);
    // A hold swapped in for a lift (or the reverse) can't inherit its rep target.
    const sameKind = like ? isTimed(like.name) === Boolean(found?.timed) : false;
    return {
      name,
      target_sets: like?.target_sets || own?.target_sets || 3,
      target_reps: own?.target_reps || (sameKind ? like?.target_reps : 0) || (found?.timed ? 30 : 10),
      rest_seconds: own?.rest_seconds ?? like?.rest_seconds ?? DEFAULT_REST,
      bodyweight: own?.bodyweight ?? found?.bodyweight ?? false,
    };
  };

  const loadPreviousFor = async (name: string) => {
    if (!session) return;
    const found = await fetchPreviousSets(supabase, [name], session.started_at, session.id);
    const sets = (found ?? keptHistory().previous).get(name);
    if (sets) setPrevious((m) => new Map(m).set(name, sets));
    const repsAt = (await fetchRepsAt(supabase, [name], session.started_at, session.id))?.get(name);
    if (repsAt) {
      setBests((m) => {
        const best = m.get(name);
        return best ? new Map(m).set(name, { ...best, repsAt }) : m;
      });
    }
  };

  const addExercises = (names: string[]) => {
    haptic("medium");
    void savePlan([...editable(), ...names.map((n) => newItem(n))]);
    for (const n of names) void loadPreviousFor(n);
    setSheet(null);
  };

  const swapExercise = (oldName: string, name: string) => {
    const list = editable();
    const index = list.findIndex((p) => p.name === oldName);
    const old = list[index];
    if (!old) return;
    haptic("medium");
    hold.cancel();
    // Sets already logged for the old exercise are kept: it shrinks to those sets
    // and the replacement goes in right after it.
    const loggedCount = setsOf(oldName).length;
    const replacement = newItem(name, old);
    const next =
      loggedCount > 0
        ? [
            ...list.slice(0, index),
            { ...old, target_sets: loggedCount, rows: loggedCount },
            replacement,
            ...list.slice(index + 1),
          ]
        : [...list.slice(0, index), replacement, ...list.slice(index + 1)];
    void savePlan(next);
    void loadPreviousFor(name);
    setSheet(null);
    if (loggedCount > 0) toast({ title: `Kept your logged sets for ${oldName}` });
  };

  const removeExercise = async (name: string) => {
    if (!session) return;
    hold.cancel();
    const next = new Map(logsRef.current);
    for (const [key, log] of next) if (log.exercise_name === name) next.delete(key);
    commitLogs(next);
    setSheet(null);
    void savePlan(editable().filter((p) => p.name !== name));
    const ok = await save(
      { table: "set_logs", kind: "delete", match: { session_id: session.id, exercise_name: name } },
      { recompute: false, quiet: true },
    );
    if (!ok) fail();
  };

  /** A new order for the session's exercises. The workout keeps its own. */
  const reorder = (names: string[]) => {
    const list = editable();
    const next = names.flatMap((n) => list.find((p) => p.name === n) ?? []);
    if (next.length === list.length) void savePlan(next);
  };

  // ── early states ─────────────────────────────────────────────────────
  if (!id || phase === "missing") {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Session" backHref="/training" />
        <ErrorState title="That session isn't here" body="It may have been discarded." />
      </Screen>
    );
  }
  if (phase === "error" || status === "error") {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Session" backHref="/training" />
        <ErrorState
          title="Couldn't load this session"
          onRetry={() => {
            setPhase("loading");
            void load();
          }}
        />
      </Screen>
    );
  }
  if (phase === "loading" || !session) return <SessionSkeleton />;

  const totalRows = plan.reduce((n, p) => n + rowsFor(p), 0);
  const loggedCount = logs.size;

  const lifted = Math.round(fromKg(volumeOf([...logs.values()], session.date), unit));
  // The clock ticks in its own small component, so a second passing redraws two numbers
  // and not every row of the workout.
  const clock = (show: (seconds: number | null) => ReactNode) => (
    <Elapsed startedAt={session.started_at} endedAt={done ? session.completed_at : null}>
      {show}
    </Elapsed>
  );

  async function finish() {
    if (!session) return;
    setFinishing(true);
    timer.skip();
    hold.cancel();
    const completed_at = new Date().toISOString();
    holdDayMoment(true);
    const ok = await completeSession(session.id);
    setFinishing(false);
    setSheet(null);
    if (!ok) return holdDayMoment(false);
    setSession({ ...session, completed_at });
    setJustFinished(true);
    // Anyone who prefers less motion gets the finished page, and one tap to say it's done.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) haptic("success");
    else setTally({ landed: [], done: false });
    window.scrollTo({ top: 0 });
  }

  // ── finished: a read-only summary until the user asks to edit ────────
  if (done && !editing) {
    const stats = sessionStats({ session, plan, logs: [...logs.values()], bests, previous, unit, exerciseInfo, volumeOf });
    return (
      <>
        <Screen tabbed={false} className="!pb-[calc(var(--float-bottom)+110px)]">
          <SubHeader
            title={session.workout_name}
            backHref={justFinished ? "/" : "/training"}
            trailing={
              <>
                <Button size="sm" onClick={() => setEditing(true)}>
                  Edit
                </Button>
                <IconButton label="Move or delete this workout" onClick={() => setPast("menu")}>
                  <MoreHorizontal className="size-5" aria-hidden="true" />
                </IconButton>
              </>
            }
          />
          <SessionSummary
            session={session}
            stats={stats}
            unit={unit}
            justFinished={justFinished}
            tally={tally}
            actions={<AfterWorkout session={session} stats={stats} unit={unit} justFinished={justFinished} />}
          />
          {/* The way out waits for the count to finish, so nothing sits over the numbers. */}
          {tally && !tally.done ? null : (
            <BottomBar>
              <Button variant="primary" size="lg" className="flex-1" href={justFinished ? "/" : "/training"}>
                Done
              </Button>
            </BottomBar>
          )}
        </Screen>
        {tally ? (
          <WorkoutComplete
            stats={stats}
            unit={unit}
            onLand={(key) => setTally((t) => (t ? { ...t, landed: [...t.landed, key] } : t))}
            onDone={() => setTally((t) => (t ? { ...t, done: true } : t))}
          />
        ) : null}
        <Sheet open={past === "menu"} onClose={() => setPast(null)} title={session.workout_name}>
          <ul className="-mx-2 -mt-1">
            <li>
              <button type="button" className={PAST_ROW} onClick={() => setPast("move")}>
                <CalendarDays className="size-5 shrink-0 text-ink-2" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold">Move to another day</span>
                  <span className="block text-caption text-ink-2">Logged on {formatShort(session.date)}</span>
                </span>
              </button>
            </li>
            <li>
              <button type="button" className={PAST_ROW} onClick={() => setPast("delete")}>
                <Trash2 className="size-5 shrink-0 text-danger" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-body font-semibold text-danger">Delete workout</span>
              </button>
            </li>
          </ul>
        </Sheet>
        <SessionActions
          session={session}
          sets={stats.sets}
          action={past === "move" || past === "delete" ? past : null}
          onClose={() => setPast(null)}
          onMoved={(date) => setSession({ ...session, date })}
          onDeleted={() => router.replace("/training")}
        />
      </>
    );
  }

  const options = sheet?.kind === "options" ? plan.find((p) => p.name === sheet.name) : undefined;
  const swapping = sheet?.kind === "swap" ? plan.find((p) => p.name === sheet.name) : undefined;
  // Open the list on the same muscle group, since that's nearly always what a swap is for.
  const swapMuscle = swapping ? exerciseInfo(swapping.name)?.muscle : undefined;
  const swapGroup = swapMuscle ? MUSCLE_GROUP[swapMuscle] : undefined;
  const restProgress = timer.rest ? 1 - timer.remaining / timer.rest.total : 0;
  const unticked = Math.max(totalRows - loggedCount, 0);
  const askToFinish = () => {
    haptic("light");
    setSheet({ kind: "finish" });
  };

  return (
    <Screen tabbed={false} className="!pb-[calc(var(--float-bottom)+110px)]">
      <SubHeader title={session.workout_name} backHref={done ? "/training" : "/"} />

      {done ? <p className="px-1 text-callout text-ink-2">Editing · {formatShort(session.date)}</p> : null}

      {/* The workout's running totals. They stay in view while the page scrolls under them. */}
      <div className="sticky z-30 -mx-1" style={{ top: "max(env(safe-area-inset-top), 8px)" }}>
        <div className="glass rounded-[22px] px-2 pb-3 pt-2.5">
          <dl className="grid grid-cols-3 divide-x divide-line">
            <div className="px-2 text-center">
              <dt className="text-caption font-medium text-ink-2">Time</dt>
              {clock((elapsed) => (
                <dd
                  className="num pt-0.5 text-title2 font-bold tabular-nums"
                  role="timer"
                  aria-label={elapsed === null ? "Time not known" : `${Math.floor(elapsed / 60)} minutes`}
                >
                  {elapsed === null ? "–" : formatClock(elapsed)}
                </dd>
              ))}
            </div>
            <div className="px-2 text-center">
              <dt className="text-caption font-medium text-ink-2">Lifted</dt>
              <dd className="flex items-baseline justify-center gap-1 pt-0.5">
                <RollingNumber value={lifted} className="num text-title2 font-bold tabular-nums" />
                <span className="text-caption text-ink-2">{unit}</span>
              </dd>
            </div>
            <div className="px-2 text-center">
              <dt className="text-caption font-medium text-ink-2">Sets</dt>
              <dd className="flex items-baseline justify-center gap-1 pt-0.5">
                <span key={loggedCount} className="num step-in text-title2 font-bold tabular-nums">
                  {loggedCount}
                </span>
                <span className="text-caption text-ink-2">of {totalRows}</span>
              </dd>
            </div>
          </dl>
          <div className="mx-2 mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <motion.div
              className="h-full rounded-full bg-accent"
              initial={false}
              animate={{ width: `${Math.min(loggedCount / Math.max(totalRows, 1), 1) * 100}%` }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        </div>
      </div>

      {plan.length === 0 ? (
        <p className="material px-4 py-5 text-callout text-ink-2">
          Nothing in this session yet. Add the first exercise below.
        </p>
      ) : null}

      {plan.length > 1 ? (
        // The order is changed from here, before the first exercise, where it can be seen.
        <div className="flex items-center justify-between pl-2">
          <p className="text-callout font-semibold text-ink-2">{plan.length} exercises</p>
          <button
            type="button"
            onClick={() => setSheet({ kind: "reorder" })}
            className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-callout font-semibold text-ink"
          >
            <ArrowUpDown className="size-[18px]" aria-hidden="true" />
            Reorder
          </button>
        </div>
      ) : null}

      {plan.map((p) => {
        const rows = rowsFor(p);
        const timed = isTimed(p.name);
        const band = usesBand(p);
        const last = lastTimeSets(previous.get(p.name), unit, timed);
        const sameLast = last.length > 1 && last.every((text) => text === last[0]);
        const record = findRecord(setsOf(p.name), bests.get(p.name), timed);
        const recordSets = findRecords(setsOf(p.name), bests.get(p.name), timed);
        return (
          <section key={p.name} className="material px-3 pb-3 pt-3" aria-label={p.name}>
            <div className="flex items-start justify-between gap-2 pb-3 pl-1">
              <div className="min-w-0 flex-1">
                {/* The name opens the exercise's history and records, without leaving the workout. */}
                <h2 className="flex">
                  <button
                    type="button"
                    onClick={() => setSheet({ kind: "history", name: p.name })}
                    aria-label={`${p.name}: history and records`}
                    className="pressable -my-1.5 flex min-h-11 min-w-0 items-center gap-0.5 text-left"
                  >
                    <span className="truncate text-headline font-semibold">{p.name}</span>
                    <ChevronRight className="size-[18px] shrink-0 text-ink-3" aria-hidden="true" />
                  </button>
                </h2>
                <p className="num text-caption font-medium text-ink-3">
                  {p.target_sets ? `${p.target_sets} × ${p.target_reps}${timed ? " s" : ""}` : "Added today"}
                  {p.rest_seconds > 0 ? ` · ${formatRest(p.rest_seconds)} rest` : ""}
                </p>
                {last.length > 0 ? (
                  <p className="flex flex-wrap items-center gap-1.5 pt-2.5" aria-label={`Last time: ${last.join(", ")}`}>
                    <span className="pr-0.5 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-ink-3">
                      Last
                    </span>
                    {(sameLast ? last.slice(0, 1) : last).map((text, i) => (
                      <span key={i} className="num rounded-full bg-fill px-2.5 py-1 text-caption font-medium text-ink-2">
                        {text}
                      </span>
                    ))}
                    {sameLast ? <span className="text-caption text-ink-3">all {last.length} sets</span> : null}
                  </p>
                ) : null}
                {record && logs.has(keyOf(p.name, record.set)) ? (
                  <p
                    key={`${record.set}:${record.kind}`}
                    className="pop-in mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-record-dim py-1 pl-2 pr-3 text-caption font-bold text-record"
                  >
                    <FlameMark size={15} />
                    {recordLabel(record.kind, timed)}
                    <span className="font-medium opacity-80">· set {record.set}</span>
                  </p>
                ) : null}
              </div>
              <IconButton
                label={`${p.name} options`}
                onClick={() => setSheet({ kind: "options", name: p.name })}
                className="border-transparent bg-transparent text-ink-2"
              >
                <MoreHorizontal className="size-5" aria-hidden="true" />
              </IconButton>
            </div>

            <div className={cn(ROW, "px-1 pb-1.5 text-[0.6875rem] font-semibold text-ink-3")} aria-hidden="true">
              <span className="text-center">Set</span>
              <span className="col-span-3 text-center">
                {band ? "Band" : !p.bodyweight ? unit : timed ? "Timer" : "Weight"}
              </span>
              <span className="text-center">{timed ? "Secs" : "Reps"}</span>
              <span />
            </div>

            <ul className="space-y-1.5">
              <AnimatePresence initial={false}>
                {Array.from({ length: rows }, (_, i) => i + 1).map((set) => {
                  const key = keyOf(p.name, set);
                  const logged = logs.has(key);
                  const value = valueFor(p, set);
                  // An unlogged hold gets a stopwatch: in the empty weight cell when there
                  // is one, otherwise on its own line under the row.
                  const holdButton =
                    timed && !logged ? (
                      <HoldButton
                        label={`${p.name} set ${set}`}
                        running={hold.active === key}
                        blocked={hold.active !== null && hold.active !== key}
                        leadIn={hold.leadIn}
                        elapsed={hold.elapsed}
                        target={hold.target}
                        onStart={() => startHold(p, set)}
                        onStop={() => stopHold(p, set)}
                      />
                    ) : null;
                  const holdInCell = p.bodyweight && !band;
                  const isRecord = logged && recordSets.has(set);
                  return (
                    <SetRow
                      key={set}
                      label={`${p.name} set ${set}`}
                      shown={openRow === key}
                      onShown={(on) => setOpenRow((open) => (on ? key : open === key ? null : open))}
                      onRemove={() => void removeSet(p, set)}
                      className={cn(logged && (isRecord ? "bg-record-dim" : "bg-accent-dim"))}
                    >
                      <div className={ROW}>
                        <span className="num text-center text-headline font-bold text-ink-2">{set}</span>
                        {band ? (
                          <>
                            <button
                              type="button"
                              className={cn(STEP_BUTTON, "disabled:opacity-40")}
                              onClick={() => nudgeBand(p, set, -1)}
                              disabled={value.band === 1}
                              aria-label={`${p.name} set ${set}: lighter band`}
                            >
                              <Minus className="size-4" aria-hidden="true" />
                            </button>
                            <span
                              className={cn(
                                "grid h-11 min-w-0 place-items-center truncate rounded-control border border-line bg-fill text-callout font-semibold",
                                value.band === null && "text-ink-3",
                              )}
                              role="status"
                              aria-label={`${p.name} set ${set} band: ${bandLabel(value.band) ?? "not set"}`}
                            >
                              {bandLabel(value.band, true) ?? "Band"}
                            </span>
                            <button
                              type="button"
                              className={cn(STEP_BUTTON, "disabled:opacity-40")}
                              onClick={() => nudgeBand(p, set, 1)}
                              disabled={value.band === BAND_MAX}
                              aria-label={`${p.name} set ${set}: heavier band`}
                            >
                              <Plus className="size-4" aria-hidden="true" />
                            </button>
                          </>
                        ) : p.bodyweight ? (
                          holdButton ? (
                            <div className="col-span-3">{holdButton}</div>
                          ) : (
                            <span className="col-span-3 grid h-11 place-items-center rounded-control border border-line bg-fill text-callout font-semibold text-ink-2">
                              Bodyweight
                            </span>
                          )
                        ) : (
                          <>
                            <button
                              type="button"
                              className={STEP_BUTTON}
                              onClick={() => nudge(p, set, -1)}
                              aria-label={`${p.name} set ${set}: ${WEIGHT_STEP[unit]} ${unit} lighter`}
                            >
                              <Minus className="size-4" aria-hidden="true" />
                            </button>
                            <input
                              id={`weight-${key}`}
                              className={FIELD}
                              inputMode="decimal"
                              placeholder={unit}
                              aria-label={`${p.name} set ${set} weight in ${unit === "kg" ? "kilograms" : "pounds"}`}
                              value={value.weight}
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) => setDraft(p, set, { weight: e.target.value })}
                              onBlur={() => commitEdit(p, set)}
                            />
                            <button
                              type="button"
                              className={STEP_BUTTON}
                              onClick={() => nudge(p, set, 1)}
                              aria-label={`${p.name} set ${set}: ${WEIGHT_STEP[unit]} ${unit} heavier`}
                            >
                              <Plus className="size-4" aria-hidden="true" />
                            </button>
                          </>
                        )}
                        <input
                          id={`reps-${key}`}
                          className={FIELD}
                          inputMode="numeric"
                          aria-label={`${p.name} set ${set} ${timed ? "seconds" : "reps"}`}
                          value={value.reps}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => setDraft(p, set, { reps: e.target.value })}
                          onBlur={() => commitEdit(p, set)}
                        />
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={logged}
                          aria-label={`${p.name} set ${set} done`}
                          onClick={() => (logged ? unlogSet(p, set) : logSet(p, set))}
                          className={cn(
                            "pressable grid size-11 place-items-center rounded-full border-2",
                            isRecord
                              ? "border-record bg-record-dim"
                              : logged
                                ? "border-accent bg-accent text-on-accent"
                                : "border-line-strong text-ink-3",
                          )}
                        >
                          {isRecord ? (
                            <FlameMark key="record" size={24} className="tick-pop" />
                          ) : (
                            <Check
                              key={logged ? "on" : "off"}
                              className={cn("size-5", logged && "tick-pop")}
                              strokeWidth={3}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </div>
                      {holdButton && !holdInCell ? <div className="pl-[26px] pt-1.5">{holdButton}</div> : null}
                    </SetRow>
                  );
                })}
              </AnimatePresence>
            </ul>

            <div className="mt-1.5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  haptic("selection");
                  patchItem(p.name, { rows: rows + 1 });
                }}
                disabled={rows >= 50}
                className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 text-callout font-semibold text-ink-2"
              >
                <Plus className="size-4" aria-hidden="true" />
                Add set
              </button>
              <p className="pr-2 text-caption text-ink-3">Swipe a set left to remove it</p>
            </div>
          </section>
        );
      })}

      <div className="flex gap-2">
        <Button className="min-w-0 flex-1" onClick={() => setSheet({ kind: "add" })}>
          <Plus className="size-[18px]" aria-hidden="true" />
          Add exercise
        </Button>
      </div>

      {!done ? (
        <div className="pt-1">
          {confirmDiscard ? (
            <div className="material space-y-3 p-4">
              <p className="text-callout text-ink-2">Discard this session and the sets logged in it?</p>
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  className="flex-1"
                  onClick={async () => {
                    timer.skip();
                    await discardSession(session.id);
                    router.replace("/");
                  }}
                >
                  Discard session
                </Button>
                <Button variant="ghost" size="sm" className="flex-1" onClick={() => setConfirmDiscard(false)}>
                  Keep going
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" className="w-full" onClick={() => setConfirmDiscard(true)}>
              Discard session
            </Button>
          )}
        </div>
      ) : null}

      <BottomBar>
        {done ? (
          <Button variant="primary" size="lg" className="flex-1" onClick={() => setEditing(false)}>
            Done editing
          </Button>
        ) : timer.rest ? (
          <>
            <button
              type="button"
              onClick={() => {
                haptic("light");
                timer.skip();
              }}
              aria-label={`Resting, ${formatRest(timer.remaining)} left. Skip rest.`}
              className="pressable relative flex min-h-[52px] min-w-0 flex-1 items-center gap-2.5 overflow-hidden rounded-full bg-fill-strong pl-4 pr-3 text-left"
            >
              <span
                className="absolute inset-y-0 left-0 bg-accent-dim transition-[width] duration-300 ease-linear"
                style={{ width: `${restProgress * 100}%` }}
                aria-hidden="true"
              />
              <Timer className="relative size-5 shrink-0 text-accent" aria-hidden="true" />
              <span className="num relative text-title2 font-bold leading-none" aria-hidden="true">
                {formatRest(timer.remaining)}
              </span>
              <span className="relative truncate text-caption font-semibold text-ink-2" aria-hidden="true">
                Skip
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                haptic("selection");
                timer.extend(30);
              }}
              aria-label="Add 30 seconds of rest"
              className="pressable num grid size-[52px] shrink-0 place-items-center rounded-full bg-fill-strong text-callout font-bold"
            >
              +30
            </button>
            <Button variant="primary" size="lg" onClick={askToFinish} disabled={loggedCount === 0}>
              Finish
            </Button>
          </>
        ) : (
          <Button variant="primary" size="lg" className="flex-1" onClick={askToFinish} disabled={loggedCount === 0}>
            {loggedCount === 0
              ? "Log a set to finish"
              : timer.justDone
                ? "Rest over · Finish session"
                : "Finish session"}
          </Button>
        )}
      </BottomBar>

      <Sheet open={Boolean(options)} onClose={() => setSheet(null)} title={options?.name ?? "Exercise"}>
        {options ? (
          <ExerciseOptions
            key={options.name}
            item={options}
            loggedSets={setsOf(options.name).length}
            onBodyweight={(bodyweight) => patchItem(options.name, { bodyweight })}
            onRest={(rest_seconds) => patchItem(options.name, { rest_seconds })}
            onSwap={() => setSheet({ kind: "swap", name: options.name })}
            onReorder={plan.length > 1 ? () => setSheet({ kind: "reorder" }) : undefined}
            onRemove={() => void removeExercise(options.name)}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={sheet?.kind === "history"}
        onClose={() => setSheet(null)}
        title={sheet?.kind === "history" ? sheet.name : "History"}
      >
        {sheet?.kind === "history" ? <ExerciseHistory key={sheet.name} name={sheet.name} inSheet /> : null}
      </Sheet>

      <Sheet open={sheet?.kind === "add"} onClose={() => setSheet(null)} title="Add exercise">
        {sheet?.kind === "add" ? (
          <ExerciseLibrary taken={plan.map((p) => p.name)} submitLabel="Add" onSubmit={addExercises} />
        ) : null}
      </Sheet>

      <Sheet open={sheet?.kind === "reorder"} onClose={() => setSheet(null)} title="Reorder exercises">
        {sheet?.kind === "reorder" ? (
          <ReorderExercises
            items={plan.map((p) => {
              const logged = setsOf(p.name).length;
              return { name: p.name, detail: `${logged} of ${rowsFor(p)} sets done` };
            })}
            onChange={reorder}
          />
        ) : null}
      </Sheet>

      {/* Finishing can't be undone from here, so it asks first. */}
      <Sheet open={sheet?.kind === "finish"} onClose={() => setSheet(null)} title="Finish workout?">
        <div className="space-y-4">
          <p className="text-callout text-ink-2">
            {loggedCount} of {totalRows} sets ticked
            {clock((elapsed) => (elapsed !== null ? `, ${formatClock(elapsed)} on the clock` : ""))}.{" "}
            {unticked > 0
              ? `The ${unticked === 1 ? "set" : `${unticked} sets`} not ticked won't be saved.`
              : "Every set is ticked."}
          </p>
          <div className="flex flex-col gap-2">
            <Button variant="primary" size="lg" onClick={finish} loading={finishing}>
              Finish workout
            </Button>
            <Button variant="ghost" onClick={() => setSheet(null)}>
              Keep going
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet open={Boolean(swapping)} onClose={() => setSheet(null)} title={`Swap ${swapping?.name ?? ""}`}>
        {swapping ? (
          <ExerciseLibrary
            taken={plan.map((p) => p.name)}
            multiple={false}
            submitLabel="Swap in"
            note="Tap one to swap it in. Only this session changes; the workout keeps its original exercise."
            initialGroup={swapGroup}
            onSubmit={([name]) => swapExercise(swapping.name, name)}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}

/**
 * Start, then stop, a timed hold. Three seconds to get into position, then it counts
 * up against the target; stopping fills in the seconds and logs the set.
 */
/** How long the workout has run, counted here so the seconds don't redraw the screen around it. */
function Elapsed({
  startedAt,
  endedAt,
  children,
}: {
  startedAt: string;
  /** When it finished. Null while it is still going. */
  endedAt: string | null;
  children: (seconds: number | null) => ReactNode;
}) {
  const now = useNow(!endedAt);
  return <>{children(sessionSeconds(startedAt, endedAt ?? now))}</>;
}

function HoldButton({
  label,
  running,
  blocked,
  leadIn,
  elapsed,
  target,
  onStart,
  onStop,
}: {
  label: string;
  running: boolean;
  /** Another row's hold is being timed. */
  blocked: boolean;
  leadIn: number;
  elapsed: number;
  target: number;
  onStart: () => void;
  onStop: () => void;
}) {
  if (!running) {
    return (
      <button
        type="button"
        onClick={onStart}
        disabled={blocked}
        aria-label={`Start the timer for ${label}`}
        className="pressable flex h-11 w-full items-center justify-center gap-2 rounded-control border border-line bg-fill text-callout font-semibold disabled:opacity-40"
      >
        <Play className="size-4 fill-current text-accent" aria-hidden="true" />
        Start hold
      </button>
    );
  }
  const counting = leadIn === 0;
  const reached = counting && target > 0 && elapsed >= target;
  return (
    <button
      type="button"
      onClick={onStop}
      aria-label={counting ? `Stop the timer for ${label} and log the hold` : `Cancel the timer for ${label}`}
      className="pressable relative flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-control border border-accent bg-fill"
    >
      <span
        className="absolute inset-y-0 left-0 bg-accent-dim transition-[width] duration-200 ease-linear"
        style={{ width: `${counting && target > 0 ? Math.min(elapsed / target, 1) * 100 : 0}%` }}
        aria-hidden="true"
      />
      {counting ? (
        <>
          <Square className="relative size-3.5 fill-current text-accent" aria-hidden="true" />
          <span className="num relative text-headline font-bold leading-none" aria-hidden="true">
            {formatRest(elapsed)}
          </span>
          <span className="relative text-caption font-semibold text-ink-2" aria-hidden="true">
            {reached ? "Target reached" : target > 0 ? `of ${formatRest(target)}` : "Stop"}
          </span>
        </>
      ) : (
        <span className="relative text-callout font-semibold" aria-hidden="true">
          Get set · <span className="num font-bold">{leadIn}</span>
        </span>
      )}
    </button>
  );
}

export function SessionSkeleton() {
  return (
    <Screen tabbed={false}>
      <SubHeader title="Session" backHref="/" />
      <div role="status" aria-label="Loading session" className="space-y-3">
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-[240px] w-full !rounded-card" />
        <Skeleton className="h-[240px] w-full !rounded-card" />
      </div>
    </Screen>
  );
}
