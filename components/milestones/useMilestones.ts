"use client";

import { useEffect, useMemo, useState } from "react";
import { badgesFor, longestStreak, type Badge } from "@/lib/badges";
import { fetchProgressSessions, recordEvents, type ProgressSession } from "@/lib/progress";
import { useStore } from "@/lib/store";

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
 */
export function useMilestones(given?: ProgressSession[] | null): Milestones {
  const { data, days, streak, example, supabase, exerciseInfo } = useStore();
  const [fetched, setFetched] = useState<ProgressSession[] | null>(null);
  const [meals, setMeals] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const userId = data?.userId;
  const own = given === undefined;
  const showingExample = example !== null;

  useEffect(() => {
    if (!userId || showingExample) return;
    let live = true;
    if (own) {
      void fetchProgressSessions(supabase).then((rows) => {
        if (!live) return;
        if (rows) setFetched(rows);
        else setFailed(true);
      });
    }
    void supabase
      .from("protein_logs")
      .select("id", { count: "exact", head: true })
      .then((res) => {
        if (!live) return;
        if (res.error || res.count === null) setFailed(true);
        else setMeals(res.count);
      });
    return () => {
      live = false;
    };
  }, [userId, showingExample, own, supabase, attempt]);

  const sessions = example ? example.sessions : own ? fetched : given;
  const mealCount = example ? example.data.proteinLogs.length : meals;
  const longest = Math.max(streak, longestStreak(days));
  const badges = useMemo(() => {
    if (!sessions || mealCount === null) return null;
    return badgesFor({
      streak: longest,
      workouts: sessions.filter((s) => s.completed_at).length,
      bests: recordEvents(sessions, exerciseInfo).length,
      meals: mealCount,
    });
  }, [sessions, mealCount, longest, exerciseInfo]);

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
