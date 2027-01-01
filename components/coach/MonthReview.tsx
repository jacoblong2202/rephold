"use client";

import { Sparkles } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { handOffQuestion } from "@/lib/coach";
import { haptic } from "@/lib/haptics";
import { buildReview, markReviewSeen, monthEnd, REVIEW_ASKED, reviewDue, reviewNow, reviewSeen, type MonthReview as Review } from "@/lib/monthReview";
import type { FoodDay } from "@/lib/overview";
import { fetchProgressSessions, recordEvents, type ProgressSession } from "@/lib/progress";
import { useStore } from "@/lib/store";
import { fromKg } from "@/lib/units";
import { bodyWeightIn } from "@/lib/weight";

/** Long enough after opening the app that it doesn't land on top of the screen coming in. */
const OPEN_AFTER_MS = 1400;

/**
 * The month in review. It opens by itself once, on the last day of the month (or in the first
 * days of the next for anyone who missed it), and any time from the coach.
 */
export function MonthReview() {
  const { status, data, days, today, unit, example, supabase, exerciseInfo, volumeOf } = useStore();
  const pathname = usePathname();
  const router = useRouter();
  const [month, setMonth] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ProgressSession[] | null | undefined>(undefined);
  const [food, setFood] = useState<Record<string, FoodDay[] | null>>({});

  const ready = status === "ready" && Boolean(data?.profile.onboarding_complete) && !example && Boolean(today);
  const joined = data?.profile.created_at.slice(0, 7);
  // Never in the middle of a workout or setup.
  const quiet = !pathname.startsWith("/training/session") && pathname !== "/onboarding";

  useEffect(() => {
    if (!ready || !today) return;
    const onAsked = () => setMonth(reviewNow(today));
    window.addEventListener(REVIEW_ASKED, onAsked);
    const due = reviewDue(today);
    const timer =
      due && quiet && joined !== undefined && joined <= due && !reviewSeen(due)
        ? setTimeout(() => setMonth(due), OPEN_AFTER_MS)
        : null;
    return () => {
      window.removeEventListener(REVIEW_ASKED, onAsked);
      if (timer) clearTimeout(timer);
    };
  }, [ready, today, quiet, joined]);

  useEffect(() => {
    if (!month || !today) return;
    let live = true;
    void fetchProgressSessions(supabase).then((rows) => {
      if (live) setSessions(rows);
    });
    const from = `${month}-01`;
    const end = monthEnd(from);
    void supabase.rpc("food_by_day", { p_from: from, p_to: end < today ? end : today }).then((res) => {
      if (live) setFood((all) => ({ ...all, [month]: res.error ? null : res.data }));
    });
    return () => {
      live = false;
    };
  }, [month, today, supabase]);

  const foodRows = month ? food[month] : undefined;
  const review = useMemo(() => {
    if (!month || !today || !data || sessions === undefined || foodRows === undefined) return null;
    const done = sessions ?? [];
    return buildReview({
      month,
      today,
      days,
      sessions: done,
      records: recordEvents(done, exerciseInfo),
      volumeOf,
      food: foodRows,
      goals: { calories: data.profile.calorie_target, protein: data.profile.protein_target_g },
      weighIns: data.bodyWeights.map((w) => ({ ...w, weight_kg: Number(w.weight_kg) })),
      habits: data.habits,
      habitLogs: data.habitLogs,
    });
  }, [month, today, data, days, sessions, foodRows, exerciseInfo, volumeOf]);

  // Counted as seen once it is put away, so one that never got looked at comes back.
  const close = () => {
    if (month && today && month === reviewDue(today)) markReviewSeen(month);
    setMonth(null);
  };
  const title = review ? `${review.name} ${review.over ? "in review" : "so far"}` : "Your month";

  return (
    <Sheet open={month !== null && ready} onClose={close} title={title}>
      {!review ? (
        <div className="space-y-2" role="status" aria-label="Adding up your month">
          <Skeleton className="h-[92px] w-full" />
          <Skeleton className="h-[160px] w-full" />
          <Skeleton className="h-[72px] w-full" />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-3 rounded-[20px] bg-fill p-4">
            <p className="flex items-baseline gap-2">
              <span className="num text-[2.5rem] font-bold leading-none">{review.counted}</span>
              <span className="text-callout text-ink-2">
                of {review.days} days counted
              </span>
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-fill-strong" aria-hidden="true">
              <div className="h-full rounded-full bg-[var(--color-signal)]" style={{ width: `${Math.round((review.counted / Math.max(review.days, 1)) * 100)}%` }} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Stat label="Workouts" value={String(review.workouts)} note={`${review.sets} sets`} />
            <Stat label="Lifted" value={Math.round(fromKg(review.volumeKg, unit)).toLocaleString("en-GB")} note={unit} />
            <Stat
              label="Personal bests"
              value={String(review.records.length)}
              note={review.records[0] ? review.records[0].name : "none this month"}
            />
            <Stat
              label="Habits"
              value={review.habitsPercent === null ? "–" : `${review.habitsPercent}%`}
              note={review.habitsPercent === null ? "none due" : "of those due"}
            />
            <Stat
              label="Food, daily average"
              value={review.food?.calories != null ? review.food.calories.toLocaleString("en-GB") : "–"}
              note={review.food ? `kcal · ${review.food.protein ?? 0} g protein` : "nothing logged"}
            />
            <Stat
              label="Body weight"
              value={
                review.weightChangeKg === null
                  ? "–"
                  : `${review.weightChangeKg > 0 ? "+" : review.weightChangeKg < 0 ? "−" : ""}${Math.abs(bodyWeightIn(review.weightChangeKg, unit)).toFixed(1)}`
              }
              note={review.weightChangeKg === null ? "not enough weigh-ins" : `${unit} over the month`}
            />
          </div>

          <div className="space-y-1 rounded-[20px] bg-fill p-4">
            <p className="text-caption font-medium text-ink-2">{review.over ? `To take into ${review.next}` : "For the rest of the month"}</p>
            <p className="text-callout">{oneThing(review)}</p>
          </div>

          <div className="space-y-2 pt-1">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => {
                haptic("light");
                handOffQuestion(
                  review.over
                    ? `Review my ${review.name}. What went well, and what is the one thing to change in ${review.next}?`
                    : `How is my ${review.name} going so far, and what should I change for the rest of it?`,
                );
                close();
                router.push("/coach");
              }}
            >
              <Sparkles className="size-[18px]" aria-hidden="true" />
              Talk it through with the coach
            </Button>
            <Button variant="ghost" className="w-full" onClick={close}>
              Done
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5 rounded-[20px] bg-fill p-3.5">
      <p className="truncate text-caption font-medium text-ink-2">{label}</p>
      <p className="num text-title2 font-bold">{value}</p>
      <p className="truncate text-caption text-ink-2">{note}</p>
    </div>
  );
}

/** The one thing the numbers point at most. Worked out here, so it costs nothing and works offline. */
function oneThing(review: Review): string {
  const share = review.counted / Math.max(review.days, 1);
  if (review.workouts === 0 && !review.food) return "Nothing was logged this month. Start with one workout or one meal and build from there.";
  if (!review.food || review.food.days < review.days * 0.5) {
    return `Food was logged on ${review.food?.days ?? 0} of ${review.days} days. Logging more of them is what would tell you the most.`;
  }
  if (review.food.proteinHit < review.food.days * 0.5) {
    return `Protein reached its target on ${review.food.proteinHit} of ${review.food.days} logged days. That is the one to fix first.`;
  }
  if (review.habitsPercent !== null && review.habitsPercent < 60) {
    return `Habits were done ${review.habitsPercent}% of the time. Pick the one that matters most and protect it.`;
  }
  if (share < 0.6) return `${review.counted} of ${review.days} days counted. Aim for one more a week.`;
  return `${review.counted} of ${review.days} days counted, with ${review.workouts} workouts. Keep the same rhythm.`;
}
