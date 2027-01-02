"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { CloudOff } from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/client";
import type { Database, Json, Row } from "./database.types";
import type { FoodFacts } from "./food";
import { addDays, todayISO, WEEKDAY_LONG, weekdayOf, weekStart } from "./dates";
import { computeDay, computeStreak, type DayInfo, type DayStatus, type Workout } from "./day";
import { buildExample, hasNoHistory, type Example } from "./example";
import {
  alreadySaved,
  forgetUnstoredDays,
  markDayStored,
  markDayUnstored,
  readOutbox,
  readUnstoredDays,
  retryable,
  runOp,
  writeOutbox,
  type Op,
} from "./outbox";
import { useReminderSync } from "./reminders";
import { findExercise, inCatalog, type Equipment, type Exercise, type Muscle } from "./exercises";
import { haptic } from "./haptics";
import { planFromWorkout } from "./plan";
import { originOf, type WorkoutMove } from "./schedule";
import { RUN_COLUMNS, type Run, type RunPlan } from "./run";
import { totalVolumeKg, type VolumeOf } from "./session";
import { clearSessionCopies } from "./sessionCache";
import { clearSnapshot, readSnapshot, saveSnapshot } from "./snapshot";
import { useTourDue } from "./tour";
import { asUnit, type Unit } from "./units";
import { uuid } from "./uuid";

export type AppData = {
  userId: string;
  email: string;
  profile: Row<"profiles">;
  workouts: Workout[];
  /** Planned workouts moved to another day or skipped, from the Monday of last week onwards. */
  moves: WorkoutMove[];
  /** Exercises the user added to the built-in library. */
  customExercises: Row<"custom_exercises">[];
  savedMeals: Row<"saved_meals">[];
  /** Logs from the Monday of last week onwards. */
  proteinLogs: Row<"protein_logs">[];
  sessions: Row<"workout_sessions">[];
  days: DayStatus[];
  /** Every weigh-in, oldest first. One per day. */
  bodyWeights: Row<"body_weights">[];
  /** Every run, oldest first, without the line each followed. */
  runs: Run[];
  /** The runs planned for the week. */
  runPlans: RunPlan[];
};

/** A run about to be saved: everything the person or the tracker supplies. */
export type RunDraft = Pick<Run, "date" | "started_at" | "completed_at" | "name" | "distance_m" | "duration_s"> &
  Partial<Pick<Run, "id" | "goal_km" | "goal_seconds" | "paused_s" | "climb_m" | "splits" | "route" | "source" | "treadmill" | "plan_id">>;

export type WorkoutDraft = {
  id?: string;
  name: string;
  weekdays: number[];
  exercises: {
    id?: string;
    name: string;
    target_sets: number;
    target_reps: number;
    rest_seconds?: number;
    bodyweight?: boolean;
  }[];
};

export type CustomExerciseDraft = {
  id?: string;
  name: string;
  muscle: Muscle;
  equipment: Equipment;
  bodyweight: boolean;
  timed: boolean;
};

/** The earliest day food and training are loaded for, and so the earliest that can be opened or added to. */
export const logFloor = (today: string) => addDays(weekStart(today), -7);

type SaveOptions = {
  /** Store the day's completion again afterwards. On unless switched off. */
  recompute?: boolean;
  /** The day the change belongs to. Today when left out. */
  date?: string;
  message?: string;
  /** Leave telling the person, and reloading, to the caller. */
  quiet?: boolean;
};

/** A meal as it is logged: whole numbers, protein, carbs and fat in grams. */
export type FoodEntry = {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  thumb: string | null;
  /** What else is known about it: weight, fibre, sugar, salt, servings. Left out, what is stored stays. */
  facts?: FoodFacts | null;
};

type ToastInput = { title: string; action?: { label: string; onClick: () => void } };
type Toast = ToastInput & { id: number };

type Store = {
  status: "loading" | "ready" | "error";
  data: AppData | null;
  /**
   * Set while the tutorial is showing example history on an account with none of its own.
   * `data` is then the example, and this holds what the screens would otherwise load
   * themselves. Nothing can be saved while it is set.
   */
  example: Example | null;
  today: string | null;
  /** Today's state, computed locally so ticks land instantly. */
  day: DayInfo | null;
  /** Day history with today's live completion folded in. */
  days: DayStatus[];
  streak: number;
  /** Display unit for weights. Storage is always kilograms. */
  unit: Unit;
  supabase: SupabaseClient<Database>;
  reload: () => Promise<void>;
  toast: (t: ToastInput) => void;

  /** Changes waiting on this phone for a connection. */
  pending: number;
  /**
   * Saves one change. With no signal it waits on the phone and is sent later, in order.
   * True when it is saved or safely waiting; false when the server refused it.
   */
  save: (op: Op, opts?: SaveOptions) => Promise<boolean>;
  /** Sends anything that is waiting. */
  sync: () => Promise<void>;

  /** Logs protein for today, or for an earlier day when one is given. */
  addProtein: (grams: number, label?: string | null, date?: string) => void;
  removeProtein: (id: string) => void;
  /** Log a meal with its calories and macros. Its protein counts towards the day's target. */
  addFood: (food: FoodEntry, date?: string) => void;
  /** Corrects a logged food in place. */
  updateFood: (id: string, food: FoodEntry) => void;
  /** Covers missed days with this week's freezes. */
  applyFreeze: (dates: string[]) => Promise<boolean>;

  updateProfile: (patch: Partial<Pick<Row<"profiles">, "display_name" | "avatar" | "protein_target_g" | "calorie_target" | "carbs_target_g" | "fat_target_g" | "onboarding_complete" | "unit" | "goal_weight_kg" | "goal_date" | "first_day" | "run_goal_km">>) => Promise<boolean>;

  /** Saves a meal for one-tap logging. Give all of `food` to keep its calories, carbs and fat too. */
  addMeal: (name: string, grams: number, food?: Pick<FoodEntry, "calories" | "carbs" | "fat" | "thumb" | "facts">) => Promise<boolean>;
  deleteMeal: (id: string) => void;

  /** Library entry for a name: built-in first, then the user's own. Null when untagged. */
  exerciseInfo: (name: string) => Exercise | null;
  /**
   * The weight moved over some sets, in kg. Bodyweight exercises count their share of what the
   * user weighed on `date` (today when left out); they count nothing until there is a weigh-in.
   */
  volumeOf: VolumeOf;
  /** Log a weigh-in for a day. A second one on the same day replaces the first. */
  logWeight: (date: string, weightKg: number) => Promise<boolean>;
  deleteWeight: (id: string) => void;

  saveCustomExercise: (draft: CustomExerciseDraft) => Promise<boolean>;
  deleteCustomExercise: (id: string) => Promise<boolean>;

  saveWorkout: (draft: WorkoutDraft) => Promise<string | null>;
  deleteWorkout: (id: string) => Promise<boolean>;
  reorderWorkouts: (orderedIds: string[]) => void;
  /** Remember a rest time or bodyweight flag on the workout an exercise came from. */
  updateExerciseDefaults: (
    workoutId: string,
    exerciseName: string,
    patch: { rest_seconds?: number; bodyweight?: boolean },
  ) => void;
  /** Moves one day's planned workout to another day, or skips it when `to` is null. The weekly plan stays as it is. */
  moveWorkout: (workoutId: string, date: string, to: string | null) => void;
  startSession: (workout: Workout) => Promise<string | null>;
  completeSession: (id: string) => Promise<boolean>;
  discardSession: (id: string) => Promise<boolean>;
  /** Puts a finished workout on another day. Its sets and times stay as they are. */
  moveSession: (session: Row<"workout_sessions">, to: string) => Promise<boolean>;
  /** Deletes a finished workout and every set logged in it. */
  deleteSession: (session: Row<"workout_sessions">) => Promise<boolean>;

  /** Saves a finished run, or one logged by hand. The day it is on counts. Null if there is nothing to save to. */
  addRun: (draft: RunDraft) => Run | null;
  /** Changes a saved run: how it felt, its note, its name or its day. */
  updateRun: (run: Run, patch: Partial<Pick<Run, "effort" | "note" | "name" | "date">>) => Promise<boolean>;
  deleteRun: (run: Run) => Promise<boolean>;
  /** Adds a planned run, or changes one when it has an id. */
  saveRunPlan: (plan: Pick<RunPlan, "kind" | "distance_km" | "weekdays"> & { id?: string }) => Promise<boolean>;
  deleteRunPlan: (id: string) => Promise<boolean>;

  /**
   * Signs out. False, and still signed in, when changes are waiting that couldn't be
   * sent: signing out would lose them, so that takes `loseChanges`.
   */
  signOut: (loseChanges?: boolean) => Promise<boolean>;
};

const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside <StoreProvider>");
  return store;
}

const SAVE_FAILED = "Couldn't save that. Try it again.";
const OFFLINE_UNSAVED = "Couldn't reach the server. That wasn't saved.";
const WAITING = "Saved on this phone. It sends when it can.";
const FROM_PHONE = "No signal. Showing what's saved on this phone.";
/** How long to wait for the server before opening with what's on the phone. */
const SLOW_MS = 3000;

function upsertDay(days: DayStatus[], userId: string, date: string, patch: Partial<DayStatus>): DayStatus[] {
  const existing = days.find((d) => d.date === date);
  const next: DayStatus = {
    user_id: userId,
    date,
    ate_well: null,
    complete: false,
    freeze_used: false,
    ...existing,
    ...patch,
  };
  return [...days.filter((d) => d.date !== date), next].sort((a, b) => a.date.localeCompare(b.date));
}

type Loaded =
  | { kind: "signed-out" }
  | { kind: "error"; date: string }
  | { kind: "ok"; date: string; data: AppData };

export function StoreProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [status, setStatus] = useState<Store["status"]>("loading");
  const [data, setData] = useState<AppData | null>(null);
  const [today, setToday] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pending, setPending] = useState(0);

  // Latest values for callbacks, so actions stay stable between renders.
  const dataRef = useRef<AppData | null>(null);
  const todayRef = useRef<string | null>(null);
  useEffect(() => {
    dataRef.current = data;
    todayRef.current = today;
  }, [data, today]);
  const recomputeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A change on its way to the server without having waited in the queue. Never rejects.
  const direct = useRef<Promise<void> | null>(null);
  // One run through the days to store at a time.
  const settling = useRef<Promise<void> | null>(null);
  // Counts changes made on screen, so a slow load never overwrites a newer one.
  const edits = useRef(0);
  const toastId = useRef(0);
  // One run through the waiting changes at a time.
  const flushing = useRef<Promise<boolean> | null>(null);
  // Said "no signal" already for this spell without one.
  const toldWaiting = useRef(false);
  // A change that could not wait was lost while offline, so the screen is ahead of the server.
  const stale = useRef(false);
  // The tutorial's example history is on screen, so nothing may be changed or saved.
  const showingExample = useRef(false);

  // ── toasts ────────────────────────────────────────────────────────────
  const toast = useCallback((t: ToastInput) => {
    const id = ++toastId.current;
    setToasts([{ ...t, id }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), t.action ? 5000 : 3200);
  }, []);

  // ── loading ───────────────────────────────────────────────────────────
  const fetchAll = useCallback(async (): Promise<Loaded> => {
    const date = todayISO();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    // No answer from the server is not the same as being signed out.
    const authStatus = authError?.status ?? 0;
    if (
      !user &&
      (authError?.name === "AuthRetryableFetchError" ||
        authStatus === 429 ||
        authStatus >= 500 ||
        navigator.onLine === false)
    ) {
      return { kind: "error", date };
    }
    if (!user) return { kind: "signed-out" };

    const since = addDays(weekStart(date), -7);
    const [profile, workouts, meals, protein, sessions, days, custom, weights, moves, runs, runPlans] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("workouts").select("*, exercises:workout_exercises(*)").order("position").order("created_at"),
      supabase.from("saved_meals").select("*").order("created_at"),
      supabase.from("protein_logs").select("*").gte("date", since).order("created_at"),
      supabase.from("workout_sessions").select("*").gte("date", since).order("started_at"),
      supabase.from("day_status").select("*").gte("date", addDays(date, -400)).order("date"),
      supabase.from("custom_exercises").select("*").order("name"),
      supabase.from("body_weights").select("*").order("date").limit(2000),
      supabase.from("workout_moves").select("*").or(`from_date.gte.${since},to_date.gte.${since}`).order("from_date"),
      supabase.from("runs").select(RUN_COLUMNS).order("started_at").limit(3000),
      supabase.from("run_plans").select("*").order("created_at"),
    ]);

    const failed = [profile, workouts, meals, protein, sessions, days, custom, weights, moves, runs, runPlans].find((r) => r.error);
    if (failed) return { kind: "error", date };

    let profileRow = profile.data;
    if (!profileRow) {
      // The sign-up trigger normally creates this; cover the gap if it didn't.
      const created = await supabase.from("profiles").insert({ id: user.id }).select().single();
      if (created.error) return { kind: "error", date };
      profileRow = created.data;
    }

    return {
      kind: "ok",
      date,
      data: {
        userId: user.id,
        email: user.email ?? "",
        profile: profileRow,
        workouts: (workouts.data ?? []).map((w) => ({
          ...w,
          exercises: [...(w.exercises ?? [])].sort((a, b) => a.position - b.position),
        })) as Workout[],
        moves: moves.data ?? [],
        customExercises: custom.data ?? [],
        savedMeals: meals.data ?? [],
        proteinLogs: protein.data ?? [],
        sessions: sessions.data ?? [],
        days: days.data ?? [],
        bodyWeights: weights.data ?? [],
        runs: (runs.data ?? []) as Run[],
        runPlans: runPlans.data ?? [],
      },
    };
  }, [supabase]);

  /** Opens with the copy on this phone. False when there isn't one, or something is already on screen. */
  const openFromPhone = useCallback(
    (date: string) => {
      const saved = readSnapshot();
      if (!saved) return false;
      stale.current = true;
      setToday(date);
      setData(saved);
      setStatus("ready");
      toast({ title: FROM_PHONE });
      return true;
    },
    [toast],
  );

  const applyLoaded = useCallback(
    (result: Loaded) => {
      if (result.kind === "signed-out") {
        clearSnapshot();
        clearSessionCopies();
        router.replace("/login");
        return;
      }
      if (result.kind === "error") {
        // What is already on screen, or kept on the phone, beats an error page.
        if (dataRef.current) {
          stale.current = true;
          setToday(result.date);
          setStatus("ready");
        } else if (!openFromPhone(result.date)) {
          setToday(result.date);
          setStatus("error");
        }
        return;
      }
      setToday(result.date);
      setData(result.data);
      setStatus("ready");
    },
    [openFromPhone, router],
  );

  // ── mutation plumbing ─────────────────────────────────────────────────
  const apply = useCallback((fn: (d: AppData) => AppData) => {
    if (showingExample.current) return;
    edits.current += 1;
    setData((d) => (d ? fn(d) : d));
  }, []);

  /**
   * Applies a change to one day. Today's completion is worked out live. An earlier
   * day's is stored, so it is worked out again here with the change in, and the
   * streak follows at once.
   */
  const applyOn = useCallback(
    (date: string, fn: (d: AppData) => AppData) => {
      apply((s) => {
        const next = fn(s);
        return date === todayRef.current
          ? next
          : { ...next, days: upsertDay(next.days, s.userId, date, { complete: computeDay(next, date).complete }) };
      });
    },
    [apply],
  );

  /** Stores the completion of every day still waiting for it. One that can't get through stays for next time. */
  const settleDays = useCallback(() => {
    if (settling.current) return settling.current;
    const work = (async () => {
      for (const [date, stamp] of Object.entries(readUnstoredDays())) {
        const result = await supabase.rpc("recompute_day", { p_date: date });
        if (retryable(result)) break;
        markDayStored(date, stamp);
      }
    })().finally(() => {
      settling.current = null;
    });
    settling.current = work;
    return work;
  }, [supabase]);

  /** Persist a day's completion after local changes settle. Today, unless another day is given. */
  const scheduleRecompute = useCallback(
    (date?: string) => {
      const target = date ?? todayRef.current;
      if (target) markDayUnstored(target);
      if (recomputeTimer.current) clearTimeout(recomputeTimer.current);
      // A run already under way read its list before this change, so go again after it.
      recomputeTimer.current = setTimeout(() => void Promise.resolve(settling.current).then(() => settleDays()), 350);
    },
    [settleDays],
  );

  /**
   * Sends the waiting changes, oldest first, stopping at the first one that can't get
   * through. Resolves true if the server refused one, which means the screen shows
   * something the server doesn't have.
   */
  const flush = useCallback(() => {
    if (flushing.current) return flushing.current;
    const work = (async () => {
      // A change already on its way was made first, so it lands (or joins the front) first.
      await direct.current;
      let refused = false;
      for (;;) {
        const next = readOutbox()[0];
        if (!next) break;
        const result = await runOp(supabase, next.op);
        if (retryable(result)) break;
        if (result.error && !alreadySaved(result)) refused = true;
        else if (next.recompute) scheduleRecompute(next.date);
        writeOutbox(readOutbox().filter((q) => q.id !== next.id));
      }
      const left = readOutbox().length;
      setPending(left);
      if (left === 0) toldWaiting.current = false;
      return refused;
    })().finally(() => {
      flushing.current = null;
    });
    flushing.current = work;
    return work;
  }, [scheduleRecompute, supabase]);

  const load = useCallback(
    async (quiet = false) => {
      // Anything waiting goes first, so what comes back already includes it.
      await flush();
      await settleDays();
      // Still offline with changes waiting: what's on screen is the truer picture.
      if (quiet && readOutbox().length > 0) return;
      if (!quiet) setStatus("loading");
      const before = edits.current;
      const result = await fetchAll();
      // A background refresh that can't get through leaves the screen as it is.
      if (quiet && result.kind === "error") return;
      // Something was changed while this was loading, so it is out of date already.
      if (quiet && result.kind === "ok" && edits.current !== before) {
        stale.current = true;
        return;
      }
      stale.current = false;
      applyLoaded(result);
    },
    [fetchAll, applyLoaded, flush, settleDays],
  );

  useEffect(() => {
    let live = true;
    let before = 0;
    // A crawling connection shouldn't hold up someone standing at a rack.
    const slow = setTimeout(() => {
      if (live && !dataRef.current) openFromPhone(todayISO());
    }, SLOW_MS);
    void flush()
      .then(() => settleDays())
      .then(() => {
        before = edits.current;
        return fetchAll();
      })
      .then((result) => {
        clearTimeout(slow);
        if (!live) return;
        // Opened from the phone and changed since: leave it, and refresh on the next sync.
        if (result.kind === "ok" && edits.current !== before) return;
        if (result.kind === "ok") stale.current = false;
        applyLoaded(result);
      });
    return () => {
      live = false;
      clearTimeout(slow);
    };
  }, [fetchAll, applyLoaded, flush, openFromPhone, settleDays]);

  // Keep the phone's copy current, and write it at once when the app is put away.
  useEffect(() => {
    if (!data) return;
    const timer = setTimeout(() => saveSnapshot(data), 800);
    const onHide = () => {
      if (document.visibilityState === "hidden") saveSnapshot(data);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [data]);

  const sync = useCallback(async () => {
    const refused = await flush();
    await settleDays();
    if (refused) {
      toast({ title: "One change couldn't be saved." });
      await load(true);
    } else if (stale.current && readOutbox().length === 0) {
      await load(true);
    }
  }, [flush, load, settleDays, toast]);

  // Midnight rollover, coming back to the app, or getting signal back.
  useEffect(() => {
    // The day turns over on the phone's own clock, signal or not: otherwise a set logged in
    // a gym with no signal the morning after would be written to yesterday.
    const newDay = () => {
      const now = todayISO();
      if (!todayRef.current || todayRef.current === now) return false;
      todayRef.current = now;
      setToday(now);
      stale.current = true;
      void load(true);
      return true;
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (!newDay()) void sync();
    };
    const onOnline = () => void sync();
    const timer = setInterval(() => {
      // Left open past midnight.
      if (document.visibilityState === "visible" && newDay()) return;
      if (readOutbox().length > 0 || stale.current || Object.keys(readUnstoredDays()).length > 0) void sync();
    }, 15000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [load, sync]);

  // While changes wait, pages leave room at the bottom for the note that says so.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-waiting", pending > 0);
  }, [pending]);

  // The phone app's reminders follow what is logged.
  useReminderSync(data, today);

  const reload = useCallback(() => load(false), [load]);

  const save = useCallback<Store["save"]>(
    async (op, opts = {}) => {
      // Example history is never the person's own, so nothing done to it is kept.
      if (showingExample.current) return false;
      const recompute = opts.recompute !== false;
      const date = opts.date ?? todayRef.current ?? undefined;
      // Noted before sending, so closing the app mid-save can't lose the day.
      if (recompute && date) markDayUnstored(date);
      const wait = (first = false) => {
        const item = { id: uuid(), op, date, recompute };
        writeOutbox(first ? [item, ...readOutbox()] : [...readOutbox(), item]);
        setPending(readOutbox().length);
      };
      // Changes land in the order they were made, so a new one joins any that are waiting
      // or still on their way. Two sent side by side could arrive the wrong way round.
      if (readOutbox().length > 0 || direct.current) {
        wait();
        void sync();
        return true;
      }
      let sent = () => {};
      const mine = new Promise<void>((resolve) => (sent = resolve));
      direct.current = mine;
      let result: Awaited<ReturnType<typeof runOp>>;
      let queued = false;
      try {
        result = await runOp(supabase, op);
        if (result.error && !alreadySaved(result) && retryable(result)) {
          // Anything waiting by now was made after this one, so it goes back in at the front.
          wait(true);
          queued = true;
        }
      } finally {
        if (direct.current === mine) direct.current = null;
        sent();
      }
      if (!result.error || alreadySaved(result)) {
        if (recompute) scheduleRecompute(opts.date);
        // Whatever queued up behind this one can go now.
        if (readOutbox().length > 0) void sync();
        return true;
      }
      if (queued) {
        if (!toldWaiting.current) {
          toldWaiting.current = true;
          toast({ title: WAITING });
        }
        return true;
      }
      if (readOutbox().length > 0) void sync();
      if (opts.quiet) return false;
      haptic("error");
      toast({ title: opts.message ?? SAVE_FAILED });
      await load(true);
      return false;
    },
    [load, scheduleRecompute, supabase, sync, toast],
  );

  /**
   * Run a write that can't wait in the queue (several steps, or a reply the caller needs).
   * On failure, say so and resync from the server.
   */
  const commit = useCallback(
    async (
      op: PromiseLike<{ error: unknown; status?: number }>,
      opts: { recompute?: boolean; message?: string; date?: string } = {},
    ) => {
      const result = await op;
      if (result.error) {
        haptic("error");
        if (retryable(result)) {
          // Reloading would fail too. Put the screen right once there's a connection.
          stale.current = true;
          toast({ title: OFFLINE_UNSAVED });
          return false;
        }
        toast({ title: opts.message ?? SAVE_FAILED });
        await load(true);
        return false;
      }
      if (opts.recompute !== false) scheduleRecompute(opts.date);
      return true;
    },
    [load, scheduleRecompute, toast],
  );

  // ── daily actions ─────────────────────────────────────────────────────
  const removeProtein = useCallback(
    (id: string) => {
      const removed = dataRef.current?.proteinLogs.find((l) => l.id === id);
      if (!removed) return;
      haptic("light");
      applyOn(removed.date, (s) => ({ ...s, proteinLogs: s.proteinLogs.filter((l) => l.id !== id) }));
      void save({ table: "protein_logs", kind: "delete", match: { id } }, { date: removed.date });
    },
    [applyOn, save],
  );

  /** Adds one row to the food log for a day. It shows in the list at once, so nothing pops up to say so. */
  const logFood = useCallback(
    (fields: Pick<Row<"protein_logs">, "grams" | "label" | "calories" | "carbs_g" | "fat_g" | "thumb" | "facts">, on: string | undefined) => {
      const d = dataRef.current;
      const today = todayRef.current;
      if (!d || !today) return;
      const date = on && on <= today ? on : today;
      const row: Row<"protein_logs"> = {
        id: uuid(),
        user_id: d.userId,
        date,
        ...fields,
        created_at: new Date().toISOString(),
      };
      applyOn(date, (s) => ({ ...s, proteinLogs: [...s.proteinLogs, row] }));
      void save({ table: "protein_logs", kind: "insert", row }, { date });
    },
    [applyOn, save],
  );

  const addProtein = useCallback<Store["addProtein"]>(
    (grams, label = null, date) => {
      haptic("medium");
      logFood(
        { grams, label, calories: null, carbs_g: null, fat_g: null, thumb: null, facts: null },
        date,
      );
    },
    [logFood],
  );

  const addFood = useCallback<Store["addFood"]>(
    (food, date) => {
      haptic("success");
      logFood(
        {
          grams: food.protein,
          label: food.name,
          calories: food.calories,
          carbs_g: food.carbs,
          fat_g: food.fat,
          thumb: food.thumb,
          facts: (food.facts ?? null) as Json | null,
        },
        date,
      );
    },
    [logFood],
  );

  const updateFood = useCallback<Store["updateFood"]>(
    (id, food) => {
      const before = dataRef.current?.proteinLogs.find((l) => l.id === id);
      if (!before) return;
      const patch = {
        label: food.name,
        grams: food.protein,
        calories: food.calories,
        carbs_g: food.carbs,
        fat_g: food.fat,
        ...(food.facts !== undefined ? { facts: food.facts as Json | null } : {}),
      };
      haptic("medium");
      applyOn(before.date, (s) => ({
        ...s,
        proteinLogs: s.proteinLogs.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      }));
      void save({ table: "protein_logs", kind: "update", patch, match: { id } }, { date: before.date });
    },
    [applyOn, save],
  );

  const applyFreeze = useCallback<Store["applyFreeze"]>(
    async (dates) => {
      const d = dataRef.current;
      if (!d || dates.length === 0) return false;
      haptic("medium");
      apply((s) => ({
        ...s,
        days: dates.reduce((days, date) => upsertDay(days, s.userId, date, { freeze_used: true }), s.days),
      }));
      return commit(
        supabase.from("day_status").upsert(
          dates.map((date) => ({ user_id: d.userId, date, freeze_used: true })),
          { onConflict: "user_id,date" },
        ),
        { recompute: false, message: "This week's freezes have already been used." },
      );
    },
    [apply, commit, supabase],
  );

  // ── profile ───────────────────────────────────────────────────────────
  const updateProfile = useCallback<Store["updateProfile"]>(
    async (patch) => {
      const d = dataRef.current;
      if (!d) return false;
      apply((s) => ({ ...s, profile: { ...s.profile, ...patch } }));
      return save({ table: "profiles", kind: "update", patch, match: { id: d.userId } });
    },
    [apply, save],
  );

  // ── saved meals ───────────────────────────────────────────────────────
  const addMeal = useCallback<Store["addMeal"]>(
    async (name, grams, food) => {
      const d = dataRef.current;
      if (!d) return false;
      const row: Row<"saved_meals"> = {
        id: uuid(),
        user_id: d.userId,
        name: name.trim(),
        grams,
        calories: food?.calories ?? null,
        carbs_g: food?.carbs ?? null,
        fat_g: food?.fat ?? null,
        facts: (food?.facts ?? null) as Json | null,
        thumb: food?.thumb ?? null,
        created_at: new Date().toISOString(),
      };
      apply((s) => ({ ...s, savedMeals: [...s.savedMeals, row] }));
      return save({ table: "saved_meals", kind: "insert", row }, { recompute: false });
    },
    [apply, save],
  );

  const deleteMeal = useCallback<Store["deleteMeal"]>(
    (id) => {
      const removed = dataRef.current?.savedMeals.find((m) => m.id === id);
      apply((s) => ({ ...s, savedMeals: s.savedMeals.filter((m) => m.id !== id) }));
      void save({ table: "saved_meals", kind: "delete", match: { id } }, { recompute: false });
      if (!removed) return;
      // One tap deletes, so one tap puts it back, where it was in the list.
      const restore = () => {
        apply((s) =>
          s.savedMeals.some((m) => m.id === removed.id)
            ? s
            : { ...s, savedMeals: [...s.savedMeals, removed].sort((a, b) => a.created_at.localeCompare(b.created_at)) },
        );
        void save({ table: "saved_meals", kind: "upsert", row: removed, onConflict: "id" }, { recompute: false });
      };
      toast({ title: `${removed.name} deleted`, action: { label: "Undo", onClick: restore } });
    },
    [apply, save, toast],
  );

  // ── exercise library ──────────────────────────────────────────────────
  const customExercises = data?.customExercises;
  const exerciseInfo = useCallback<Store["exerciseInfo"]>(
    (name) => findExercise(name, customExercises),
    [customExercises],
  );

  const weighIns = data?.bodyWeights;
  const volumeOf = useCallback<VolumeOf>(
    (sets, date) => {
      // The weigh-in on or before the day, else the first one after it.
      const list = weighIns ?? [];
      const before = date ? list.filter((w) => w.date <= date) : list;
      const at = before.length > 0 ? before[before.length - 1] : list[0];
      return totalVolumeKg(sets, exerciseInfo, at ? Number(at.weight_kg) : 0);
    },
    [weighIns, exerciseInfo],
  );

  // ── body weight ───────────────────────────────────────────────────────
  const logWeight = useCallback<Store["logWeight"]>(
    async (date, weightKg) => {
      const d = dataRef.current;
      if (!d) return false;
      const existing = d.bodyWeights.find((w) => w.date === date);
      const row: Row<"body_weights"> = {
        id: existing?.id ?? uuid(),
        user_id: d.userId,
        date,
        weight_kg: weightKg,
        created_at: existing?.created_at ?? new Date().toISOString(),
      };
      haptic("medium");
      apply((s) => ({
        ...s,
        bodyWeights: [...s.bodyWeights.filter((w) => w.date !== date), row].sort((a, b) => a.date.localeCompare(b.date)),
      }));
      return save({ table: "body_weights", kind: "upsert", row, onConflict: "user_id,date" }, { recompute: false });
    },
    [apply, save],
  );

  const deleteWeight = useCallback<Store["deleteWeight"]>(
    (id) => {
      const removed = dataRef.current?.bodyWeights.find((w) => w.id === id);
      if (!removed) return;
      haptic("light");
      apply((s) => ({ ...s, bodyWeights: s.bodyWeights.filter((w) => w.id !== id) }));
      void save({ table: "body_weights", kind: "delete", match: { id } }, { recompute: false });
      toast({
        title: "Weigh-in removed",
        action: { label: "Undo", onClick: () => void logWeight(removed.date, Number(removed.weight_kg)) },
      });
    },
    [apply, logWeight, save, toast],
  );

  const saveCustomExercise = useCallback<Store["saveCustomExercise"]>(
    async (draft) => {
      const d = dataRef.current;
      const name = draft.name.trim();
      if (!d || !name) return false;
      const clash =
        inCatalog(name) ||
        d.customExercises.some((c) => c.id !== draft.id && c.name.toLowerCase() === name.toLowerCase());
      if (clash) {
        toast({ title: "There's already an exercise with that name." });
        return false;
      }
      const existing = d.customExercises.find((c) => c.id === draft.id);
      const row: Row<"custom_exercises"> = {
        id: existing?.id ?? uuid(),
        user_id: d.userId,
        name,
        muscle: draft.muscle,
        equipment: draft.equipment,
        bodyweight: draft.bodyweight,
        timed: draft.timed,
        created_at: existing?.created_at ?? new Date().toISOString(),
      };
      apply((s) => ({
        ...s,
        customExercises: [...s.customExercises.filter((c) => c.id !== row.id), row].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      }));
      return commit(supabase.from("custom_exercises").upsert(row, { onConflict: "id" }), { recompute: false });
    },
    [apply, commit, supabase, toast],
  );

  const deleteCustomExercise = useCallback<Store["deleteCustomExercise"]>(
    async (id) => {
      apply((s) => ({ ...s, customExercises: s.customExercises.filter((c) => c.id !== id) }));
      return commit(supabase.from("custom_exercises").delete().eq("id", id), { recompute: false });
    },
    [apply, commit, supabase],
  );

  // ── workouts and sessions ─────────────────────────────────────────────
  const saveWorkout = useCallback<Store["saveWorkout"]>(
    async (draft) => {
      const d = dataRef.current;
      if (!d) return null;
      const id = draft.id ?? uuid();
      const existing = d.workouts.find((w) => w.id === id);
      const workoutRow = {
        id,
        user_id: d.userId,
        name: draft.name.trim(),
        weekdays: [...draft.weekdays].sort(),
        position: existing?.position ?? d.workouts.reduce((max, w) => Math.max(max, w.position), -1) + 1,
        created_at: existing?.created_at ?? new Date().toISOString(),
      };
      const exercises: Row<"workout_exercises">[] = draft.exercises.map((e, i) => ({
        id: e.id ?? uuid(),
        workout_id: id,
        user_id: d.userId,
        name: e.name.trim(),
        target_sets: e.target_sets,
        target_reps: e.target_reps,
        rest_seconds: e.rest_seconds ?? 90,
        bodyweight: e.bodyweight ?? false,
        position: i,
      }));

      apply((s) => ({
        ...s,
        workouts: existing
          ? s.workouts.map((w) => (w.id === id ? { ...workoutRow, exercises } : w))
          : [...s.workouts, { ...workoutRow, exercises }],
      }));

      const saved = await supabase.from("workouts").upsert(workoutRow, { onConflict: "id" });
      let error: unknown = saved.error;
      if (!error) {
        const keep = exercises.map((e) => e.id);
        const removed = (existing?.exercises ?? []).filter((e) => !keep.includes(e.id)).map((e) => e.id);
        if (removed.length) {
          error = (await supabase.from("workout_exercises").delete().in("id", removed)).error;
        }
      }
      if (!error && exercises.length) {
        error = (await supabase.from("workout_exercises").upsert(exercises, { onConflict: "id" })).error;
      }
      const ok = await commit(Promise.resolve({ error }));
      return ok ? id : null;
    },
    [apply, commit, supabase],
  );

  const deleteWorkout = useCallback<Store["deleteWorkout"]>(
    async (id) => {
      apply((s) => ({ ...s, workouts: s.workouts.filter((w) => w.id !== id) }));
      return commit(supabase.from("workouts").delete().eq("id", id));
    },
    [apply, commit, supabase],
  );

  const workoutOrderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reorderWorkouts = useCallback<Store["reorderWorkouts"]>(
    (orderedIds) => {
      apply((s) => {
        const position = new Map(orderedIds.map((id, i) => [id, i]));
        const workouts = s.workouts
          .map((w) => (position.has(w.id) ? { ...w, position: position.get(w.id)! } : w))
          .sort((a, b) => a.position - b.position);
        return { ...s, workouts };
      });
      if (workoutOrderTimer.current) clearTimeout(workoutOrderTimer.current);
      workoutOrderTimer.current = setTimeout(() => {
        const rows = dataRef.current?.workouts.map((w) => {
          const row: Partial<Workout> = { ...w };
          delete row.exercises;
          return row as Row<"workouts">;
        });
        if (rows) void commit(supabase.from("workouts").upsert(rows, { onConflict: "id" }), { recompute: false });
      }, 500);
    },
    [apply, commit, supabase],
  );

  const updateExerciseDefaults = useCallback<Store["updateExerciseDefaults"]>(
    (workoutId, exerciseName, patch) => {
      const exercise = dataRef.current?.workouts
        .find((w) => w.id === workoutId)
        ?.exercises.find((e) => e.name === exerciseName);
      if (!exercise) return;
      apply((s) => ({
        ...s,
        workouts: s.workouts.map((w) =>
          w.id === workoutId
            ? { ...w, exercises: w.exercises.map((e) => (e.id === exercise.id ? { ...e, ...patch } : e)) }
            : w,
        ),
      }));
      void commit(supabase.from("workout_exercises").update(patch).eq("id", exercise.id), { recompute: false });
    },
    [apply, commit, supabase],
  );

  /** Puts one move on the list, or takes it off when `to` is the day the plan has it on. */
  const putMove = useCallback(
    (workoutId: string, origin: string, to: string | null) => {
      const d = dataRef.current;
      const today = todayRef.current;
      if (!d || !today) return;
      const is = (m: WorkoutMove) => m.workout_id === workoutId && m.from_date === origin;
      const existing = d.moves.find(is);
      if (to === origin) {
        apply((s) => ({ ...s, moves: s.moves.filter((m) => !is(m)) }));
        void save({ table: "workout_moves", kind: "delete", match: { workout_id: workoutId, from_date: origin } });
        return;
      }
      const row: WorkoutMove = {
        id: existing?.id ?? uuid(),
        user_id: d.userId,
        workout_id: workoutId,
        from_date: origin,
        to_date: to,
        created_at: existing?.created_at ?? new Date().toISOString(),
      };
      apply((s) => ({ ...s, moves: [...s.moves.filter((m) => !is(m)), row] }));
      void save({ table: "workout_moves", kind: "upsert", row, onConflict: "user_id,workout_id,from_date" });
    },
    [apply, save],
  );

  const moveWorkout = useCallback<Store["moveWorkout"]>(
    (workoutId, date, to) => {
      const d = dataRef.current;
      const workout = d?.workouts.find((w) => w.id === workoutId);
      if (!d || !workout) return;
      haptic("medium");
      const origin = originOf(d.moves, workoutId, date);
      const before = d.moves.find((m) => m.workout_id === workoutId && m.from_date === origin);
      putMove(workoutId, origin, to);
      toast({
        title: to === null ? `${workout.name} skipped` : `${workout.name} moved to ${to === todayRef.current ? "today" : WEEKDAY_LONG[weekdayOf(to)]}`,
        action: { label: "Undo", onClick: () => putMove(workoutId, origin, before ? before.to_date : origin) },
      });
    },
    [putMove, toast],
  );

  const startSession = useCallback<Store["startSession"]>(
    async (workout) => {
      const d = dataRef.current;
      const date = todayRef.current;
      if (!d || !date) return null;
      const open = d.sessions.find((s) => s.date === date && s.workout_id === workout.id);
      if (open) return open.id;
      const row: Row<"workout_sessions"> = {
        id: uuid(),
        user_id: d.userId,
        workout_id: workout.id,
        workout_name: workout.name,
        date,
        started_at: new Date().toISOString(),
        completed_at: null,
        // The session keeps its own exercise list, so swaps don't touch the workout.
        plan: planFromWorkout(workout),
      };
      apply((s) => ({ ...s, sessions: [...s.sessions, row] }));
      const ok = await save(
        { table: "workout_sessions", kind: "insert", row },
        { message: "Couldn't start the session." },
      );
      return ok ? row.id : null;
    },
    [apply, save],
  );

  const completeSession = useCallback<Store["completeSession"]>(
    async (id) => {
      const completed_at = new Date().toISOString();
      apply((s) => ({
        ...s,
        sessions: s.sessions.map((x) => (x.id === id ? { ...x, completed_at } : x)),
      }));
      return save({ table: "workout_sessions", kind: "update", patch: { completed_at }, match: { id } });
    },
    [apply, save],
  );

  const discardSession = useCallback<Store["discardSession"]>(
    async (id) => {
      apply((s) => ({ ...s, sessions: s.sessions.filter((x) => x.id !== id) }));
      return save({ table: "workout_sessions", kind: "delete", match: { id } });
    },
    [apply, save],
  );

  /**
   * Changes which finished workouts the days hold. Whether a day counts depends on them, so
   * each day touched is worked out again: here for the days on this phone, and by the server
   * for all of them. `change` gets the first day the phone holds in full.
   */
  const changeSessions = useCallback(
    (dates: string[], change: (sessions: Row<"workout_sessions">[], since: string) => Row<"workout_sessions">[]) => {
      apply((s) => {
        const now = todayRef.current;
        if (!now) return s;
        const since = addDays(weekStart(now), -7);
        const next = { ...s, sessions: change(s.sessions, since) };
        // Older days aren't held in full here, so only the server can say whether they still count.
        const held = dates.filter((d) => d !== now && d >= since);
        return {
          ...next,
          days: held.reduce(
            (days, d) => upsertDay(days, s.userId, d, { complete: computeDay(next, d).complete }),
            next.days,
          ),
        };
      });
    },
    [apply],
  );

  const moveSession = useCallback<Store["moveSession"]>(
    async (session, to) => {
      const from = session.date;
      if (to === from) return true;
      changeSessions([from, to], (sessions, since) => {
        const rest = sessions.filter((x) => x.id !== session.id);
        return to < since
          ? rest
          : [...rest, { ...session, date: to }].sort((a, b) => a.started_at.localeCompare(b.started_at));
      });
      const ok = await save(
        { table: "workout_sessions", kind: "update", patch: { date: to }, match: { id: session.id } },
        { date: to, message: "Couldn't move the workout." },
      );
      // The day it left is counted again too.
      if (ok) scheduleRecompute(from);
      return ok;
    },
    [changeSessions, save, scheduleRecompute],
  );

  const deleteSession = useCallback<Store["deleteSession"]>(
    async (session) => {
      changeSessions([session.date], (sessions) => sessions.filter((x) => x.id !== session.id));
      return save(
        { table: "workout_sessions", kind: "delete", match: { id: session.id } },
        { date: session.date, message: "Couldn't delete the workout." },
      );
    },
    [changeSessions, save],
  );

  // ── runs ──────────────────────────────────────────────────────────────
  const addRun = useCallback<Store["addRun"]>(
    (draft) => {
      const d = dataRef.current;
      if (!d || showingExample.current) return null;
      const row = {
        id: draft.id ?? uuid(),
        user_id: d.userId,
        date: draft.date,
        started_at: draft.started_at,
        completed_at: draft.completed_at,
        name: draft.name.trim().slice(0, 60) || "Run",
        goal_km: draft.goal_km ?? null,
        goal_seconds: draft.goal_seconds ?? null,
        distance_m: draft.distance_m,
        duration_s: draft.duration_s,
        paused_s: draft.paused_s ?? 0,
        climb_m: draft.climb_m ?? null,
        splits: (draft.splits ?? []) as Json,
        source: draft.source ?? "gps",
        treadmill: draft.treadmill ?? false,
        effort: null,
        note: null,
        plan_id: draft.plan_id ?? null,
        created_at: new Date().toISOString(),
      };
      const route = draft.route && draft.route.length > 1 ? draft.route : null;
      const run: Run = { ...row, route };
      applyOn(run.date, (s) => ({
        ...s,
        runs: [...s.runs.filter((r) => r.id !== run.id), run].sort((a, b) => a.started_at.localeCompare(b.started_at)),
      }));
      void save(
        { table: "runs", kind: "upsert", row: { ...row, route: route as Json | null }, onConflict: "id" },
        { date: run.date, message: "Couldn't save the run." },
      );
      return run;
    },
    [applyOn, save],
  );

  const updateRun = useCallback<Store["updateRun"]>(
    async (run, patch) => {
      const to = patch.date ?? run.date;
      const change = (s: AppData) => ({
        ...s,
        runs: s.runs.map((r) => (r.id === run.id ? { ...r, ...patch } : r)),
      });
      if (to === run.date) apply(change);
      else {
        applyOn(to, change);
        // The day it left is worked out again with the run gone from it.
        applyOn(run.date, (s) => s);
      }
      const ok = await save(
        { table: "runs", kind: "update", patch, match: { id: run.id } },
        { recompute: to !== run.date, date: to, message: "Couldn't save the change." },
      );
      if (ok && to !== run.date) scheduleRecompute(run.date);
      return ok;
    },
    [apply, applyOn, save, scheduleRecompute],
  );

  const deleteRun = useCallback<Store["deleteRun"]>(
    async (run) => {
      applyOn(run.date, (s) => ({ ...s, runs: s.runs.filter((r) => r.id !== run.id) }));
      return save(
        { table: "runs", kind: "delete", match: { id: run.id } },
        { date: run.date, message: "Couldn't delete the run." },
      );
    },
    [applyOn, save],
  );

  const saveRunPlan = useCallback<Store["saveRunPlan"]>(
    async (plan) => {
      const d = dataRef.current;
      if (!d) return false;
      const old = plan.id ? d.runPlans.find((p) => p.id === plan.id) : undefined;
      const row: RunPlan = {
        id: old?.id ?? uuid(),
        user_id: d.userId,
        kind: plan.kind,
        distance_km: plan.distance_km,
        weekdays: [...plan.weekdays].sort((a, b) => a - b),
        created_at: old?.created_at ?? new Date().toISOString(),
      };
      apply((s) => ({ ...s, runPlans: [...s.runPlans.filter((p) => p.id !== row.id), row] }));
      return save(
        { table: "run_plans", kind: "upsert", row, onConflict: "id" },
        { recompute: false, message: "Couldn't save the planned run." },
      );
    },
    [apply, save],
  );

  const deleteRunPlan = useCallback<Store["deleteRunPlan"]>(
    async (id) => {
      apply((s) => ({ ...s, runPlans: s.runPlans.filter((p) => p.id !== id) }));
      return save(
        { table: "run_plans", kind: "delete", match: { id } },
        { recompute: false, message: "Couldn't remove the planned run." },
      );
    },
    [apply, save],
  );

  const signOut = useCallback<Store["signOut"]>(
    async (loseChanges = false) => {
      await flush();
      await settleDays();
      // Whatever is still waiting belongs to this account and can't follow it out.
      if (readOutbox().length > 0 && !loseChanges) return false;
      writeOutbox([]);
      setPending(0);
      forgetUnstoredDays();
      clearSnapshot();
      clearSessionCopies();
      const { error } = await supabase.auth.signOut();
      // No answer from the server still signs this phone out.
      if (error) await supabase.auth.signOut({ scope: "local" });
      router.replace("/login");
      router.refresh();
      return true;
    },
    [flush, router, settleDays, supabase],
  );

  // ── derived ───────────────────────────────────────────────────────────
  // While the tutorial runs on an account with nothing logged, the screens are handed
  // example history in place of `data`. It lives only here: what is loaded, kept on the
  // phone and saved above is always the account's own.
  const touring = useTourDue();
  const example = useMemo(
    () =>
      touring && data && today && data.profile.onboarding_complete && hasNoHistory(data)
        ? buildExample(data, today)
        : null,
    [touring, data, today],
  );
  useEffect(() => {
    showingExample.current = example !== null;
  }, [example]);
  const shown = example?.data ?? data;

  const day = useMemo(() => (shown && today ? computeDay(shown, today) : null), [shown, today]);

  const days = useMemo(() => {
    if (!shown || !today || !day) return [];
    return upsertDay(shown.days, shown.userId, today, { complete: day.complete });
  }, [shown, today, day]);

  const streak = useMemo(() => (today ? computeStreak(days, today) : 0), [days, today]);

  const unit = asUnit(shown?.profile.unit);
  // Rebuilt only when something in it changes, so a toast coming or going doesn't redraw every screen.
  const store = useMemo<Store>(
    () => ({
      status,
      data: shown,
      example,
      today,
      day,
      days,
      streak,
      unit,
      supabase,
      reload,
      toast,
      pending,
      save,
      sync,
      addProtein,
      removeProtein,
      addFood,
      updateFood,
      applyFreeze,
      updateProfile,
      addMeal,
      deleteMeal,
      exerciseInfo,
      volumeOf,
      logWeight,
      deleteWeight,
      saveCustomExercise,
      deleteCustomExercise,
      saveWorkout,
      deleteWorkout,
      reorderWorkouts,
      updateExerciseDefaults,
      moveWorkout,
      startSession,
      completeSession,
      discardSession,
      moveSession,
      deleteSession,
      addRun,
      updateRun,
      deleteRun,
      saveRunPlan,
      deleteRunPlan,
      signOut,
    }),
    [
      status,
      shown,
      example,
      today,
      day,
      days,
      streak,
      unit,
      supabase,
      reload,
      toast,
      pending,
      save,
      sync,
      addProtein,
      removeProtein,
      addFood,
      updateFood,
      applyFreeze,
      updateProfile,
      addMeal,
      deleteMeal,
      exerciseInfo,
      volumeOf,
      logWeight,
      deleteWeight,
      saveCustomExercise,
      deleteCustomExercise,
      saveWorkout,
      deleteWorkout,
      reorderWorkouts,
      updateExerciseDefaults,
      moveWorkout,
      startSession,
      completeSession,
      discardSession,
      moveSession,
      deleteSession,
      addRun,
      updateRun,
      deleteRun,
      saveRunPlan,
      deleteRunPlan,
      signOut,
    ],
  );

  return (
    <StoreContext.Provider value={store}>
      <MotionConfig reducedMotion="user">
        {children}
        <Toaster
          toasts={toasts}
          pending={pending}
          onDismiss={(id) => setToasts((l) => l.filter((t) => t.id !== id))}
        />
      </MotionConfig>
    </StoreContext.Provider>
  );
}

function Toaster({
  toasts,
  pending,
  onDismiss,
}: {
  toasts: Toast[];
  pending: number;
  onDismiss: (id: number) => void;
}) {
  return (
    <div
      className="toasts pointer-events-none fixed inset-x-0 z-[60] mx-auto flex w-full max-w-[430px] flex-col items-center gap-2 px-5"
      style={{ bottom: "calc(var(--float-bottom) + 90px + var(--live-bar, 0px))" }}
      role="status"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout="position"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="glass pointer-events-auto flex min-h-[52px] max-w-full items-center gap-3 rounded-full py-1.5 pl-5 pr-1.5"
          >
            <span className="truncate text-callout font-medium">{t.title}</span>
            {t.action ? (
              <button
                type="button"
                className="pressable min-h-10 shrink-0 rounded-full bg-fill-strong px-4 text-callout font-semibold"
                onClick={() => {
                  t.action?.onClick();
                  onDismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            ) : (
              <span className="w-3.5" />
            )}
          </motion.div>
        ))}
      </AnimatePresence>
      {pending > 0 ? (
        <p className="glass fade-in flex min-h-9 items-center gap-2 rounded-full px-4 text-caption font-medium text-ink-2">
          <CloudOff className="size-3.5" aria-hidden="true" />
          <span className="num">
            {pending} {pending === 1 ? "change" : "changes"} waiting to send
          </span>
        </p>
      ) : null}
    </div>
  );
}
