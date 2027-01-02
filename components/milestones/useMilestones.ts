"use client";

import { useEffect, useMemo, useState } from "react";
import { badgesFor, earlyWorkouts, longestStreak, type Badge } from "@/lib/badges";
import { caloriesOnTarget } from "@/lib/overview";
import { fetchProgressSessions, recordEvents, type ProgressSession } from "@/lib/progress";
import { useStore } from "@/lib/store";
import { goalOutlook } from "@/lib/weight";

/** What the phone doesn't keep and has to ask for: counts over the whole history. */
type Counted = { meals: number; scans: number; calorieDays: number; proteinDays: number; groups: number; coachAsks: number };

export type Milestones = {
  /** Null until the workouts and meals have been counted. */
  badges: Badge[] | null;
  earned: number;
  /** The longest run on record, never shorter than the current one. */
  longest: number;
  failed: boolean;
  retry: () => void;
};

/**
 * The streak and the badges. Workouts and meals are counted over the whole history, which the
 * phone doesn't keep, so they are read here. A page that has the workouts already passes them in.
 * `recount` is any string that changes when something was logged, to count again.
 */
export function useMilestones(given?: ProgressSession[] | null, options?: { recount?: string; wait?: boolean }): Milestones {
  const { data, days, streak, today, example, supabase, exerciseInfo, volumeOf } = useStore();
  const [fetched, setFetched] = useState<ProgressSession[] | null>(null);
  const [counted, setCounted] = useState<Counted | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const userId = data?.userId;
  const own = given === undefined;
  const showingExample = example !== null;
  const calorieGoal = data?.profile.calorie_target ?? null;
  const proteinGoal = data?.profile.protein_target_g ?? 0;
  /** Counts again whenever this changes, and not at all while waiting. */
  const recount = options?.recount;
  const wait = options?.wait ?? false;

  useEffect(() => {
    if (!userId || showingExample || !today || wait) return;
    let live = true;
    if (own) {
      void fetchProgressSessions(supabase).then((rows) => {
        if (!live) return;
        if (rows) setFetched(rows);
        else setFailed(true);
      });
    }
    const count = (table: "protein_logs" | "coach_asks") => supabase.from(table).select("id", { count: "exact", head: true });
    void Promise.all([
      count("protein_logs"),
      count("protein_logs").not("thumb", "is", null),
      count("coach_asks"),
      supabase.rpc("food_by_day", { p_from: "2000-01-01", p_to: today }),
      supabase.rpc("my_groups"),
    ]).then(([meals, scans, asks, food, groups]) => {
      if (!live) return;
      if (meals.error || meals.count === null || scans.error || asks.error || food.error || groups.error) {
        setFailed(true);
        return;
      }
      const eaten = (food.data ?? []).filter((d) => d.entries > 0);
      setCounted({
        meals: meals.count,
        scans: scans.count ?? 0,
        coachAsks: asks.count ?? 0,
        calorieDays: eaten.filter((d) => d.with_calories > 0 && caloriesOnTarget(d.calories, calorieGoal)).length,
        proteinDays: proteinGoal > 0 ? eaten.filter((d) => d.protein_g >= proteinGoal).length : 0,
        groups: groups.data?.length ?? 0,
      });
    });
    return () => {
      live = false;
    };
  }, [userId, showingExample, own, supabase, attempt, today, calorieGoal, proteinGoal, recount, wait]);

  const sessions = example ? example.sessions : own ? fetched : given;
  const exampleMeals = example ? example.data.proteinLogs.length : null;
  const counts = useMemo<Counted | null>(
    () => (exampleMeals === null ? counted : { meals: exampleMeals, scans: 0, calorieDays: 0, proteinDays: 0, groups: 0, coachAsks: 0 }),
    [exampleMeals, counted],
  );
  const longest = Math.max(streak, longestStreak(days));
  const weighIns = data?.bodyWeights;
  const goalKg = data?.profile.goal_weight_kg == null ? null : Number(data.profile.goal_weight_kg);
  const badges = useMemo(() => {
    if (!sessions || !counts) return null;
    const done = sessions.filter((s) => s.completed_at);
    const reached = goalKg !== null && weighIns ? goalOutlook(weighIns, goalKg, null, today ?? "")?.reached : false;
    return badgesFor({
      ...counts,
      streak: longest,
      workouts: done.length,
      bests: recordEvents(sessions, exerciseInfo).length,
      tonnes: done.reduce((sum, s) => sum + volumeOf(s.set_logs, s.date), 0) / 1000,
      exercises: new Set(done.flatMap((s) => s.set_logs.map((l) => l.exercise_name))).size,
      weighIns: weighIns?.length ?? 0,
      goalReached: reached ? 1 : 0,
      earlyWorkouts: earlyWorkouts(done.map((s) => s.completed_at)),
    });
  }, [sessions, counts, longest, exerciseInfo, volumeOf, weighIns, goalKg, today]);

  return {
    badges,
    earned: badges?.filter((b) => b.earned).length ?? 0,
    longest,
    failed: failed && !badges,
    retry: () => {
      setFailed(false);
      setAttempt((n) => n + 1);
    },
  };
}
