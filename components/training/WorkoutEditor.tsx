"use client";

import { Reorder, useDragControls } from "framer-motion";
import { ArrowLeftRight, Copy, GripVertical, Minus, Plus, Trash2 } from "@/components/ui/icons";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { Button, IconButton } from "@/components/ui/Button";
import { FieldLabel, WeekdayPicker } from "@/components/ui/controls";
import { ErrorState, Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import type { Workout } from "@/lib/day";
import { describeExercise, MUSCLE_GROUP, type Exercise } from "@/lib/exercises";
import { haptic } from "@/lib/haptics";
import { DEFAULT_REST, formatRest } from "@/lib/plan";
import { useStore } from "@/lib/store";
import { uuid } from "@/lib/uuid";
import { CustomExerciseForm, ExerciseLibrary } from "./ExerciseLibrary";
import { coverageOf, MuscleCoverage } from "./MuscleCoverage";

type DraftExercise = {
  key: string;
  id?: string;
  name: string;
  target_sets: number;
  target_reps: number;
  rest_seconds?: number;
  bodyweight?: boolean;
};

const newKey = uuid;

export function WorkoutEditor() {
  const id = useSearchParams().get("id");
  const { status, data, reload } = useStore();

  if (status === "error") {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Workout" backHref="/training" />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }
  if (status === "loading" || !data) return <EditorSkeleton />;

  const workout = id ? data.workouts.find((w) => w.id === id) : undefined;
  if (id && !workout) {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Workout" backHref="/training" />
        <ErrorState
          title="That workout isn't here"
          body="It may have been deleted on another device."
        />
      </Screen>
    );
  }

  return <EditorForm key={workout?.id ?? "new"} workout={workout} />;
}

export function EditorSkeleton() {
  return (
    <Screen tabbed={false}>
      <SubHeader title="Workout" backHref="/training" />
      <div role="status" aria-label="Loading workout" className="space-y-3">
        <Skeleton className="h-[52px] w-full !rounded-[16px]" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-[130px] w-full !rounded-card" />
        <Skeleton className="h-[130px] w-full !rounded-card" />
      </div>
    </Screen>
  );
}

function EditorForm({ workout }: { workout?: Workout }) {
  const router = useRouter();
  const { saveWorkout, deleteWorkout, toast, exerciseInfo } = useStore();
  const [name, setName] = useState(workout?.name ?? "");
  const [weekdays, setWeekdays] = useState<number[]>(workout?.weekdays ?? []);
  const [exercises, setExercises] = useState<DraftExercise[]>(
    workout?.exercises.map((e) => ({ key: e.id, ...e })) ?? [],
  );
  const [saving, setSaving] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [picking, setPicking] = useState(false);
  const [tagging, setTagging] = useState<string | null>(null);
  // The exercise being replaced, by its key.
  const [replacing, setReplacing] = useState<string | null>(null);
  const replaced = exercises.find((e) => e.key === replacing);
  const replacedMuscle = replaced ? exerciseInfo(replaced.name)?.muscle : undefined;

  const named = exercises.filter((e) => e.name.trim());
  const canSave = name.trim().length > 0 && named.length > 0;

  const patch = (key: string, change: Partial<DraftExercise>) =>
    setExercises((list) => list.map((e) => (e.key === key ? { ...e, ...change } : e)));

  function addExercises(names: string[]) {
    haptic("medium");
    setExercises((list) => [
      ...list,
      ...names.map((n) => {
        const found = exerciseInfo(n);
        return {
          key: newKey(),
          name: n,
          target_sets: 3,
          target_reps: found?.timed ? 30 : 10,
          rest_seconds: found?.timed ? 60 : DEFAULT_REST,
          bodyweight: found?.bodyweight ?? false,
        };
      }),
    ]);
    setPicking(false);
  }

  /** Puts another exercise in the same place, with the same sets and rest. */
  function replaceExercise(key: string, next: string) {
    haptic("medium");
    setExercises((list) =>
      list.map((e) => {
        if (e.key !== key) return e;
        const was = exerciseInfo(e.name);
        const found = exerciseInfo(next);
        // A hold put in for a lift (or the reverse) can't keep its rep target.
        const sameKind = Boolean(was?.timed) === Boolean(found?.timed);
        return {
          ...e,
          name: next,
          target_reps: sameKind ? e.target_reps : found?.timed ? 30 : 10,
          bodyweight: found?.bodyweight ?? false,
        };
      }),
    );
    setReplacing(null);
  }

  async function save() {
    if (!canSave) return;
    setSaving(true);
    const savedId = await saveWorkout({
      id: workout?.id,
      name,
      weekdays,
      exercises: named.map(({ id, name, target_sets, target_reps, rest_seconds, bodyweight }) => ({
        id,
        name,
        target_sets,
        target_reps,
        rest_seconds,
        bodyweight,
      })),
    });
    if (savedId) {
      haptic("success");
      router.push("/training");
    } else setSaving(false);
  }

  /** A copy with no days set, so the week's plan doesn't double up by accident. */
  async function duplicate() {
    if (!canSave) return;
    setDuplicating(true);
    const copyId = await saveWorkout({
      name: `${name.trim()} copy`.slice(0, 60),
      weekdays: [],
      exercises: named.map(({ name, target_sets, target_reps, rest_seconds, bodyweight }) => ({
        name,
        target_sets,
        target_reps,
        rest_seconds,
        bodyweight,
      })),
    });
    setDuplicating(false);
    if (!copyId) return;
    haptic("success");
    toast({ title: "Duplicated. Pick its days and rename it." });
    router.push(`/training/workout?id=${copyId}`);
  }

  return (
    <Screen tabbed={false} className="!pb-[calc(var(--float-bottom)+110px)]">
      <SubHeader title={workout ? "Edit workout" : "New workout"} backHref="/training" />

      <div>
        <FieldLabel htmlFor="workout-name">Name</FieldLabel>
        <input
          id="workout-name"
          className="field"
          value={name}
          maxLength={60}
          placeholder="Push day"
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          enterKeyHint="done"
        />
      </div>

      <div className="pt-2">
        <p className="px-1 pb-2 text-callout font-medium text-ink-2">Days</p>
        <WeekdayPicker value={weekdays} onChange={setWeekdays} />
      </div>

      <div className="pt-2">
        <p className="px-1 pb-2 text-callout font-medium text-ink-2">Exercises</p>
        {exercises.length === 0 ? (
          <p className="material px-4 py-5 text-callout text-ink-2">
            No exercises yet. Pick them from the list, several at a time.
          </p>
        ) : (
          <Reorder.Group
            axis="y"
            values={exercises.map((e) => e.key)}
            onReorder={(keys) =>
              setExercises((list) => (keys as string[]).map((k) => list.find((e) => e.key === k)!))
            }
            className="space-y-2.5"
          >
            {exercises.map((e) => (
              <ExerciseCard
                key={e.key}
                exercise={e}
                info={exerciseInfo(e.name)}
                onTag={() => setTagging(e.name)}
                onReplace={() => setReplacing(e.key)}
                onChange={(change) => patch(e.key, change)}
                onRemove={() => setExercises((list) => list.filter((x) => x.key !== e.key))}
              />
            ))}
          </Reorder.Group>
        )}
        <Button className="mt-3 w-full" onClick={() => setPicking(true)}>
          <Plus className="size-[18px]" aria-hidden="true" />
          Add exercises
        </Button>
      </div>

      {named.length > 0 ? (
        <MuscleCoverage title="Sets per muscle group in this workout" totals={coverageOf(named, exerciseInfo)} />
      ) : null}

      {workout ? (
        <div className="space-y-1 pt-4">
          <Button className="w-full" onClick={duplicate} loading={duplicating} disabled={!canSave}>
            {duplicating ? null : <Copy className="size-[18px]" aria-hidden="true" />}
            Duplicate workout
          </Button>
          {confirmDelete ? (
            <div className="material space-y-3 p-4">
              <p className="text-callout text-ink-2">
                Delete <span className="font-semibold text-ink">{workout.name}</span>? Past sessions stay
                in your history.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  className="flex-1"
                  onClick={async () => {
                    await deleteWorkout(workout.id);
                    router.push("/training");
                  }}
                >
                  Delete workout
                </Button>
                <Button variant="ghost" size="sm" className="flex-1" onClick={() => setConfirmDelete(false)}>
                  Keep
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" className="w-full text-danger" onClick={() => setConfirmDelete(true)}>
              Delete workout
            </Button>
          )}
        </div>
      ) : null}

      <BottomBar>
        <Button variant="primary" size="lg" className="flex-1" onClick={save} loading={saving} disabled={!canSave}>
          {workout ? "Save changes" : "Save workout"}
        </Button>
      </BottomBar>

      <Sheet open={picking} onClose={() => setPicking(false)} title="Add exercises">
        {picking ? (
          <ExerciseLibrary taken={exercises.map((e) => e.name)} submitLabel="Add" onSubmit={addExercises} />
        ) : null}
      </Sheet>

      <Sheet open={Boolean(replaced)} onClose={() => setReplacing(null)} title={`Replace ${replaced?.name ?? ""}`}>
        {replaced ? (
          <ExerciseLibrary
            taken={exercises.map((e) => e.name)}
            multiple={false}
            submitLabel="Replace"
            note="Tap one to put it in the same place. Sets, reps and rest stay as they are."
            initialGroup={replacedMuscle ? MUSCLE_GROUP[replacedMuscle] : undefined}
            onSubmit={([next]) => replaceExercise(replaced.key, next)}
          />
        ) : null}
      </Sheet>

      <Sheet open={tagging !== null} onClose={() => setTagging(null)} title="Set its muscle">
        {tagging !== null ? (
          <CustomExerciseForm initial={{ name: tagging }} lockName onSaved={() => setTagging(null)} />
        ) : null}
      </Sheet>
    </Screen>
  );
}

function ExerciseCard({
  exercise,
  info,
  onTag,
  onReplace,
  onChange,
  onRemove,
}: {
  exercise: DraftExercise;
  info: Exercise | null;
  onTag: () => void;
  onReplace: () => void;
  onChange: (change: Partial<DraftExercise>) => void;
  onRemove: () => void;
}) {
  const controls = useDragControls();
  const label = exercise.name.trim() || "exercise";
  return (
    <Reorder.Item
      value={exercise.key}
      dragListener={false}
      dragControls={controls}
      className="material space-y-3 p-3"
      whileDrag={{ scale: 1.02, boxShadow: "0 14px 32px rgb(0 0 0 / 0.55)" }}
    >
      <div className="flex items-center gap-1.5">
        <span
          role="img"
          aria-label={`Reorder ${label}`}
          onPointerDown={(e) => {
            haptic("selection");
            controls.start(e);
          }}
          className="-ml-1.5 grid h-12 w-8 shrink-0 cursor-grab touch-none place-items-center text-ink-3 active:cursor-grabbing"
        >
          <GripVertical className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-headline font-semibold">{exercise.name}</p>
          {info ? (
            <p className="truncate text-caption text-ink-2">{describeExercise(info)}</p>
          ) : (
            <button
              type="button"
              onClick={onTag}
              className="-my-2 inline-flex min-h-11 items-center text-caption font-semibold text-accent"
            >
              Set its muscle so it counts in Progress
            </button>
          )}
        </div>
        <IconButton
          label={`Replace ${label} with another exercise`}
          onClick={onReplace}
          className="-mr-1.5 border-transparent bg-transparent text-ink-2"
        >
          <ArrowLeftRight className="size-[18px]" aria-hidden="true" />
        </IconButton>
        <IconButton label={`Remove ${label}`} onClick={onRemove} className="border-transparent bg-transparent text-ink-3">
          <Trash2 className="size-[18px]" aria-hidden="true" />
        </IconButton>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <MiniStepper
          label="Sets"
          value={exercise.target_sets}
          min={1}
          max={20}
          onChange={(target_sets) => onChange({ target_sets })}
        />
        {info?.timed ? (
          <MiniStepper
            label="Seconds"
            value={exercise.target_reps}
            min={5}
            max={600}
            step={5}
            onChange={(target_reps) => onChange({ target_reps })}
          />
        ) : (
          <MiniStepper
            label="Reps"
            value={exercise.target_reps}
            min={1}
            max={100}
            onChange={(target_reps) => onChange({ target_reps })}
          />
        )}
        <MiniStepper
          label="Rest"
          value={exercise.rest_seconds ?? DEFAULT_REST}
          min={0}
          max={300}
          step={15}
          format={(s) => (s === 0 ? "Off" : formatRest(s))}
          onChange={(rest_seconds) => onChange({ rest_seconds })}
        />
        <button
          type="button"
          role="switch"
          aria-checked={exercise.bodyweight ?? false}
          onClick={() => {
            haptic("selection");
            onChange({ bodyweight: !exercise.bodyweight });
          }}
          className={cn(
            "pressable min-h-[54px] rounded-full border px-3 text-callout font-semibold",
            exercise.bodyweight ? "border-accent bg-accent-dim text-ink" : "border-line bg-fill text-ink-2",
          )}
        >
          Bodyweight
        </button>
      </div>
    </Reorder.Item>
  );
}

function MiniStepper({
  label,
  value,
  min,
  max,
  step = 1,
  format = String,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (n: number) => string;
  onChange: (n: number) => void;
}) {
  const set = (n: number) => {
    haptic("selection");
    onChange(Math.max(min, Math.min(max, n)));
  };
  const btn =
    "pressable grid size-11 shrink-0 place-items-center rounded-full bg-fill-strong text-ink disabled:opacity-40";
  return (
    <div
      role="group"
      aria-label={label}
      className="flex items-center justify-between rounded-full border border-line bg-fill p-1"
    >
      <button type="button" className={btn} onClick={() => set(value - step)} disabled={value <= min} aria-label={label === "Rest" ? "Less rest" : `Fewer ${label.toLowerCase()}`}>
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <p className="text-center leading-none" aria-live="polite">
        <span className="num block text-title2 font-bold leading-none">{format(value)}</span>
        <span className="text-[0.6875rem] font-semibold text-ink-3">{label}</span>
      </p>
      <button type="button" className={btn} onClick={() => set(value + step)} disabled={value >= max} aria-label={`More ${label.toLowerCase()}`}>
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
