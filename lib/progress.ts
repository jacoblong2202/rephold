import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { addDays } from "./dates";
import {
  emptyGroups,
  groupCredit,
  muscleCredit,
  type Exercise,
  type Group,
  type Muscle,
} from "./exercises";
import { estimate1rm, heavier } from "./units";

/** A session with its sets, as the Progress view loads them. */
export type ProgressSession = {
  id: string;
  date: string;
  completed_at: string | null;
  workout_name: string;
  set_logs: { exercise_name: string; set_number: number; reps: number; weight_kg: number; band: number | null }[];
};

type Info = (name: string) => Exercise | null;

/**
 * Every finished session with its sets, newest first. Records compare against everything
 * before them. A workout still under way, or one left unfinished, isn't counted anywhere
 * on Progress: not in the totals, and so not in the records or the muscle map either.
 */
export async function fetchProgressSessions(supabase: SupabaseClient<Database>): Promise<ProgressSession[] | null> {
  const res = await supabase
    .from("workout_sessions")
    .select("id, date, completed_at, workout_name, set_logs(exercise_name, set_number, reps, weight_kg, band)")
    .not("completed_at", "is", null)
    .order("date", { ascending: false })
    .limit(1000);
  return res.error ? null : (res.data as ProgressSession[]);
}

export type Balance = {
  current: Record<Group, number>;
  previous: Record<Group, number>;
  muscles: { current: Partial<Record<Muscle, number>>; previous: Partial<Record<Muscle, number>> };
  /** Sets this period from exercises with no muscle set, by name. */
  untagged: Map<string, number>;
  sets: number;
};

/**
 * Working sets per muscle group over the last `days`, against the `days` before.
 * A set counts 1 for the main muscle and 0.5 for each helper.
 */
export function muscleBalance(sessions: ProgressSession[], info: Info, today: string, days: number): Balance {
  const currentFrom = addDays(today, -(days - 1));
  const previousFrom = addDays(today, -(2 * days - 1));
  const balance: Balance = {
    current: emptyGroups(),
    previous: emptyGroups(),
    muscles: { current: {}, previous: {} },
    untagged: new Map(),
    sets: 0,
  };

  for (const s of sessions) {
    if (s.date > today || s.date < previousFrom) continue;
    const which = s.date >= currentFrom ? "current" : "previous";
    for (const log of s.set_logs) {
      const exercise = info(log.exercise_name);
      if (which === "current") balance.sets += 1;
      if (!exercise) {
        if (which === "current") {
          balance.untagged.set(log.exercise_name, (balance.untagged.get(log.exercise_name) ?? 0) + 1);
        }
        continue;
      }
      for (const [group, value] of Object.entries(groupCredit(exercise)) as [Group, number][]) {
        balance[which][group] += value;
      }
      const muscles = balance.muscles[which];
      for (const [muscle, value] of Object.entries(muscleCredit(exercise)) as [Muscle, number][]) {
        muscles[muscle] = (muscles[muscle] ?? 0) + value;
      }
    }
  }
  return balance;
}

/** How an exercise's progress is measured: load, reps at bodyweight, or seconds held. */
export type TrendKind = "weight" | "reps" | "hold";

export type LiftTrend = {
  name: string;
  kind: TrendKind;
  /** Best per session, oldest first: estimated 1RM in kg, most reps in a set, or longest hold in seconds. */
  points: { date: string; value: number }[];
  latest: number;
  change: number;
};

/**
 * The exercises trained most often in the window, with how each has moved.
 * Weighted lifts track estimated 1RM. Bodyweight, ring and band moves have no load
 * to track, so they follow the best set of reps; holds follow the longest hold.
 */
export function liftTrends(sessions: ProgressSession[], info: Info, today: string, days = 90, limit = 5): LiftTrend[] {
  const from = addDays(today, -(days - 1));
  const inWindow = sessions.filter((s) => s.date >= from && s.date <= today);

  const weighted = new Set<string>();
  for (const s of inWindow) {
    for (const log of s.set_logs) if (Number(log.weight_kg) > 0) weighted.add(log.exercise_name);
  }
  const kindOf = (name: string): TrendKind | null => {
    const exercise = info(name);
    if (exercise?.timed) return "hold";
    if (weighted.has(name)) return "weight";
    // A barbell lift logged with no weight says nothing about strength, so it's left out.
    return exercise?.bodyweight ? "reps" : null;
  };

  const byLift = new Map<string, { kind: TrendKind; perDate: Map<string, number> }>();
  for (const s of inWindow) {
    for (const log of s.set_logs) {
      const kind = kindOf(log.exercise_name);
      if (!kind) continue;
      const weight = Number(log.weight_kg);
      if (kind === "weight" && weight <= 0) continue;
      const value = kind === "weight" ? estimate1rm(weight, log.reps) : log.reps;
      const lift = byLift.get(log.exercise_name) ?? { kind, perDate: new Map<string, number>() };
      lift.perDate.set(s.date, Math.max(lift.perDate.get(s.date) ?? 0, value));
      byLift.set(log.exercise_name, lift);
    }
  }
  return [...byLift.entries()]
    .sort((a, b) => b[1].perDate.size - a[1].perDate.size || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, { kind, perDate }]) => {
      const points = [...perDate.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, value]) => ({ date, value }));
      const latest = points[points.length - 1].value;
      return { name, kind, points, latest, change: latest - points[0].value };
    });
}

export type RecordEvent = {
  date: string;
  name: string;
  kind: "weight" | "reps";
  weightKg: number;
  reps: number;
  timed: boolean;
  /** How far past the old best it went: kilograms for a weight record, reps or seconds otherwise. */
  gain: number;
};

/** The least a session needs for records and trends: its day and what was lifted. */
export type LoggedSession = { date: string; set_logs: { exercise_name: string; reps: number; weight_kg: number }[] };

/**
 * Every time a session beat the lifter's previous best for an exercise: a heavier top
 * weight, or for unweighted exercises more reps (or a longer hold). The first session
 * of an exercise sets the baseline and isn't a record. Needs the whole history.
 */
export function recordEvents(sessions: LoggedSession[], info: Info): RecordEvent[] {
  const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  const best = new Map<string, { weight: number; reps: number }>();
  const events: RecordEvent[] = [];

  for (const s of ordered) {
    const byName = new Map<string, { weight: number; reps: number; topReps: number }>();
    for (const log of s.set_logs) {
      const weight = Number(log.weight_kg);
      const seen = byName.get(log.exercise_name) ?? { weight: 0, reps: 0, topReps: 0 };
      if (weight > seen.weight) {
        seen.weight = weight;
        seen.topReps = log.reps;
      } else if (weight === seen.weight) {
        seen.topReps = Math.max(seen.topReps, log.reps);
      }
      seen.reps = Math.max(seen.reps, log.reps);
      byName.set(log.exercise_name, seen);
    }
    for (const [name, top] of byName) {
      const before = best.get(name);
      if (before) {
        const timed = info(name)?.timed ?? false;
        if (heavier(top.weight, before.weight)) {
          events.push({
            date: s.date,
            name,
            kind: "weight",
            weightKg: top.weight,
            reps: top.topReps,
            timed,
            gain: top.weight - before.weight,
          });
        } else if (before.weight === 0 && top.weight === 0 && top.reps > before.reps) {
          events.push({ date: s.date, name, kind: "reps", weightKg: 0, reps: top.reps, timed, gain: top.reps - before.reps });
        }
      }
      best.set(name, {
        weight: Math.max(before?.weight ?? 0, top.weight),
        reps: Math.max(before?.reps ?? 0, top.reps),
      });
    }
  }
  return events.reverse();
}

export type RecentBest = {
  /** Kilograms on the bar when true; reps, or seconds held, when nothing was loaded. */
  weighted: boolean;
  /** The best of each workout, oldest first. */
  values: number[];
};

/**
 * Each exercise's best over its last few workouts: the top weight, or the most reps when it
 * was never loaded. Enough for a small line beside an exercise.
 */
export function recentBests(sessions: LoggedSession[], limit = 8): Map<string, RecentBest> {
  const perExercise = new Map<string, { weight: number; reps: number }[]>();
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    const tops = new Map<string, { weight: number; reps: number }>();
    for (const log of s.set_logs) {
      const top = tops.get(log.exercise_name) ?? { weight: 0, reps: 0 };
      top.weight = Math.max(top.weight, Number(log.weight_kg));
      top.reps = Math.max(top.reps, log.reps);
      tops.set(log.exercise_name, top);
    }
    for (const [name, top] of tops) perExercise.set(name, [...(perExercise.get(name) ?? []), top]);
  }
  const bests = new Map<string, RecentBest>();
  for (const [name, tops] of perExercise) {
    const weighted = tops.some((t) => t.weight > 0);
    // A loaded lift logged once with no weight would read as a collapse, so that workout is left out.
    const values = weighted ? tops.filter((t) => t.weight > 0).map((t) => t.weight) : tops.map((t) => t.reps);
    bests.set(name, { weighted, values: values.slice(-limit) });
  }
  return bests;
}
