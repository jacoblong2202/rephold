"use client";

import { ArrowLeftRight } from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { Button } from "@/components/ui/Button";
import { ToggleRow } from "@/components/ui/controls";
import { ErrorState, Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { formatWeekdays, WEEK_ORDER, WEEKDAY_LONG } from "@/lib/dates";
import { GROUP_LABEL, MUSCLE_GROUP, type Group } from "@/lib/exercises";
import { haptic } from "@/lib/haptics";
import { buildPlan, DEFAULT_ANSWERS, estimateMinutes, type PlanAnswers } from "@/lib/planBuilder";
import { useStore, type WorkoutDraft } from "@/lib/store";
import { ExerciseLibrary } from "./ExerciseLibrary";
import { addCoverage, coverageOf, MuscleCoverage } from "./MuscleCoverage";
import { PlanQuestions } from "./PlanQuestions";

const listDays = (days: string[]) =>
  days.length <= 1 ? (days[0] ?? "") : `${days.slice(0, -1).join(", ")} and ${days[days.length - 1]}`;

type Swap = { workout: number; exercise: number } | null;

export function PlanBuilder() {
  const router = useRouter();
  const { status, data, reload, saveWorkout, deleteWorkout, toast, exerciseInfo } = useStore();
  const [answers, setAnswers] = useState<PlanAnswers>(DEFAULT_ANSWERS);
  const [plan, setPlan] = useState<WorkoutDraft[] | null>(null);
  const [replace, setReplace] = useState(false);
  const [swap, setSwap] = useState<Swap>(null);
  const [saving, setSaving] = useState(false);

  if (status === "error") {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Build a plan" backHref="/training" />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }
  if (status === "loading" || !data) {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Build a plan" backHref="/training" />
        <div role="status" aria-label="Loading" className="space-y-3">
          <Skeleton className="h-[220px] w-full !rounded-card" />
          <Skeleton className="h-[160px] w-full !rounded-card" />
        </div>
      </Screen>
    );
  }

  // ── step one: the questions ──────────────────────────────────────────
  if (!plan) {
    return (
      <Screen tabbed={false} className="!pb-[calc(var(--float-bottom)+110px)]">
        <SubHeader title="Build a plan" backHref="/training" />
        <p className="px-1 pb-2 text-callout text-ink-2">
          Five answers, and you get a week of workouts to check before anything is saved.
        </p>
        <PlanQuestions answers={answers} onChange={setAnswers} />
        <BottomBar>
          <Button
            variant="primary"
            size="lg"
            className="flex-1"
            disabled={answers.days.length === 0}
            onClick={() => {
              haptic("medium");
              setPlan(buildPlan(answers));
              window.scrollTo({ top: 0 });
            }}
          >
            {answers.days.length === 0 ? "Pick your days" : "Show my plan"}
          </Button>
        </BottomBar>
      </Screen>
    );
  }

  // ── step two: the plan, before it's saved ────────────────────────────
  const existing = data.workouts;
  const weekly = plan
    .map((w) => coverageOf(w.exercises, exerciseInfo, w.weekdays.length))
    .reduce(addCoverage, coverageOf([], exerciseInfo));
  const missing = (Object.keys(weekly) as Group[]).filter((g) => weekly[g] === 0);
  // Days this plan would share with a workout that's already there.
  const takenDays = new Set(existing.flatMap((w) => w.weekdays));
  const planDays = new Set(plan.flatMap((w) => w.weekdays));
  const clashes = WEEK_ORDER.filter((d) => takenDays.has(d) && planDays.has(d)).map((d) => WEEKDAY_LONG[d]);
  const swapping = swap ? plan[swap.workout]?.exercises[swap.exercise] : undefined;
  const swapMuscle = swapping ? exerciseInfo(swapping.name)?.muscle : undefined;

  function applySwap(name: string) {
    if (!swap || !plan || !swapping) return;
    const found = exerciseInfo(name);
    const wasTimed = exerciseInfo(swapping.name)?.timed ?? false;
    const nowTimed = found?.timed ?? false;
    haptic("medium");
    setPlan(
      plan.map((w, wi) =>
        wi !== swap.workout
          ? w
          : {
              ...w,
              exercises: w.exercises.map((e, ei) =>
                ei !== swap.exercise
                  ? e
                  : {
                      ...e,
                      name,
                      target_reps: wasTimed === nowTimed ? e.target_reps : nowTimed ? 30 : 10,
                      bodyweight: found?.bodyweight ?? false,
                    },
              ),
            },
      ),
    );
    setSwap(null);
  }

  async function save() {
    if (!plan) return;
    setSaving(true);
    const old = existing.map((w) => w.id);
    for (const workout of plan) {
      if ((await saveWorkout(workout)) === null) return setSaving(false);
    }
    if (replace) for (const id of old) await deleteWorkout(id);
    haptic("success");
    toast({ title: "Plan saved. Open any workout to change it." });
    router.push("/training");
  }

  return (
    <Screen tabbed={false} className="!pb-[calc(var(--float-bottom)+110px)]">
      <SubHeader
        title="Your plan"
        backHref="/training"
        trailing={
          <Button size="sm" onClick={() => setPlan(null)} disabled={saving}>
            Change answers
          </Button>
        }
      />

      {plan.length === 0 ? (
        <p className="material px-4 py-5 text-callout text-ink-2">
          Nothing fits those answers. Change them and try again.
        </p>
      ) : (
        <>
          <MuscleCoverage title="Sets per muscle group each week" totals={weekly} />
          {missing.length > 0 ? (
            <p className="px-1 text-callout text-ink-2">
              Nothing here trains {missing.map((g) => GROUP_LABEL[g].toLowerCase()).join(" or ")} with the kit you picked.
              {missing.includes("back") ? " A pull-up bar, rings or a band opens up rows and pull-ups." : ""}
            </p>
          ) : null}

          {plan.map((w, wi) => (
            <section key={w.name} className="material p-1.5" aria-label={w.name}>
              <div className="px-3.5 pb-1.5 pt-3">
                <h2 className="text-title2 font-semibold tracking-tight">{w.name}</h2>
                <p className="text-callout text-ink-2">
                  {formatWeekdays(w.weekdays)} · about {estimateMinutes(w.exercises)} min
                </p>
              </div>
              <ul>
                {w.exercises.map((e, ei) => {
                  const timed = exerciseInfo(e.name)?.timed ?? false;
                  return (
                    <li key={e.name}>
                      <button
                        type="button"
                        onClick={() => setSwap({ workout: wi, exercise: ei })}
                        aria-label={`${e.name}, ${e.target_sets} sets of ${e.target_reps}${timed ? " seconds" : ""}. Swap for another exercise.`}
                        className="pressable flex min-h-[56px] w-full items-center gap-3 rounded-[22px] px-3.5 text-left active:bg-fill"
                      >
                        <span className="min-w-0 flex-1 truncate text-body font-semibold">{e.name}</span>
                        <span className="num shrink-0 text-headline font-bold text-ink-2">
                          {e.target_sets} × {e.target_reps}
                          {timed ? " s" : ""}
                        </span>
                        <ArrowLeftRight className="size-4 shrink-0 text-ink-3" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          <p className="px-1 text-caption text-ink-3">
            Tap an exercise to swap it. Sets, reps, rest and days can all be changed after saving.
          </p>

          {existing.length > 0 ? (
            <ToggleRow
              label="Replace my current workouts"
              hint={`Removes the ${existing.length === 1 ? "workout" : `${existing.length} workouts`} you have now. Logged sessions stay in History.`}
              checked={replace}
              onChange={setReplace}
            />
          ) : null}
          {clashes.length > 0 && !replace ? (
            <p className="px-1 text-callout text-ink-2">
              You already have a workout on {listDays(clashes)}. Saving keeps both, so{" "}
              {clashes.length === 1 ? "that day" : "those days"} will show two to pick from. Switch on Replace above, or
              change the days on either workout afterwards.
            </p>
          ) : null}
        </>
      )}

      <BottomBar>
        <Button
          variant="primary"
          size="lg"
          className="flex-1"
          onClick={save}
          loading={saving}
          disabled={plan.length === 0}
        >
          {replace ? "Replace and save plan" : "Save plan"}
        </Button>
      </BottomBar>

      <Sheet open={Boolean(swapping)} onClose={() => setSwap(null)} title={`Swap ${swapping?.name ?? ""}`}>
        {swapping && swap ? (
          <ExerciseLibrary
            taken={plan[swap.workout].exercises.map((e) => e.name)}
            multiple={false}
            submitLabel="Swap in"
            note="Tap one to swap it in."
            initialGroup={swapMuscle ? MUSCLE_GROUP[swapMuscle] : undefined}
            onSubmit={([name]) => applySwap(name)}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}
