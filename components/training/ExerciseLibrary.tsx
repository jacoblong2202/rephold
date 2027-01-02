"use client";

import { Check, ChevronLeft, Pencil, Play, Plus, Search } from "@/components/ui/icons";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Chip, FieldLabel, ToggleRow } from "@/components/ui/controls";
import { cn } from "@/lib/cn";
import { demoFor } from "@/lib/demos";
import {
  CATALOG,
  describeExercise,
  EQUIPMENT,
  EQUIPMENT_LABEL,
  fromCustom,
  GROUP_LABEL,
  MUSCLE_GROUP,
  MUSCLE_LABEL,
  musclesIn,
  searchRank,
  type Equipment,
  type Exercise,
  type Group,
  type Muscle,
} from "@/lib/exercises";
import { haptic } from "@/lib/haptics";
import { useStore, type CustomExerciseDraft } from "@/lib/store";
import { ExerciseDemo } from "./ExerciseDemo";

/** Filter order: the way people think about a session, not the chart's order. */
const FILTER_GROUPS: Group[] = ["chest", "back", "shoulders", "arms", "legs", "core"];

type Editing = { id?: string; name: string } | null;

/**
 * The exercise list: search, filter by muscle and kit, tick one or several.
 * Lives inside a sheet, so everything here sits on plain fills.
 */
export function ExerciseLibrary({
  taken,
  multiple = true,
  submitLabel,
  note,
  initialGroup,
  onSubmit,
}: {
  /** Already in the workout or session: shown as added, not selectable. */
  taken: string[];
  multiple?: boolean;
  /** Multi-select: "Add" becomes "Add 3 exercises". Single: tapping a row submits. */
  submitLabel: string;
  note?: string;
  initialGroup?: Group;
  onSubmit: (names: string[]) => void;
}) {
  const { data } = useStore();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<Group | null>(initialGroup ?? null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [editing, setEditing] = useState<Editing>(null);
  /** The exercise whose demo is open. The list stays as it was underneath. */
  const [preview, setPreview] = useState<Exercise | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const scrolled = useRef(0);
  const scroller = () => listRef.current?.closest<HTMLElement>('[role="dialog"]') ?? null;

  // Back from a demo: the list is where it was left.
  useEffect(() => {
    const el = listRef.current?.closest<HTMLElement>('[role="dialog"]');
    if (el) el.scrollTop = preview ? 0 : scrolled.current;
  }, [preview]);

  const custom = data?.customExercises;
  const all = useMemo(
    () => [...(custom ?? []).map(fromCustom), ...CATALOG].sort((a, b) => a.name.localeCompare(b.name)),
    [custom],
  );
  const takenSet = useMemo(() => new Set(taken.map((t) => t.toLowerCase())), [taken]);

  const q = query.trim().toLowerCase();
  // The list follows the typing a beat behind, so a letter never waits for 300 rows to redraw.
  const sought = useDeferredValue(q);
  const filtering = Boolean(q || group || equipment);
  const results = useMemo(() => {
    const found = all.flatMap((e) => {
      if ((group && MUSCLE_GROUP[e.muscle] !== group) || (equipment && e.equipment !== equipment)) return [];
      const rank = sought ? searchRank(e, sought) : 0;
      return rank === null ? [] : [{ e, rank }];
    });
    // Names that hold the words come first, then other names for it, then near misses.
    // Within each, the shortest name: "pull up" wants Pull-up before Band-assisted pull-up.
    return found
      .sort((a, b) => a.rank - b.rank || (sought ? a.e.name.length - b.e.name.length : 0))
      .map((f) => f.e);
  }, [all, group, equipment, sought]);

  /** What the user already trains, first, so the usual picks are one tap away. */
  const recent = useMemo(() => {
    if (filtering) return [];
    const names = [...new Set((data?.workouts ?? []).flatMap((w) => w.exercises.map((e) => e.name.toLowerCase())))];
    return names
      .map((n) => all.find((e) => e.name.toLowerCase() === n))
      .filter((e): e is Exercise => Boolean(e) && !takenSet.has(e!.name.toLowerCase()))
      .slice(0, 6);
  }, [filtering, data?.workouts, all, takenSet]);

  const choose = (name: string) => {
    if (!multiple) return onSubmit([name]);
    haptic("selection");
    setPicked((list) => (list.includes(name) ? list.filter((n) => n !== name) : [...list, name]));
  };

  if (editing) {
    const row = custom?.find((c) => c.id === editing.id);
    return (
      <CustomExerciseForm
        key={editing.id ?? "new"}
        initial={
          row
            ? { id: row.id, ...fromCustom(row) }
            : { name: editing.name, muscle: group ? musclesIn(group)[0] : undefined, equipment: equipment ?? undefined }
        }
        onBack={() => setEditing(null)}
        onSaved={(name, created) => {
          setEditing(null);
          setQuery("");
          if (!created) return;
          if (multiple) setPicked((list) => [...list, name]);
          else onSubmit([name]);
        }}
      />
    );
  }

  const exact = all.some((e) => e.name.toLowerCase() === q);
  const row = (e: Exercise, section: string) => (
    <ExerciseRow
      key={`${section}:${e.name}`}
      exercise={e}
      added={takenSet.has(e.name.toLowerCase())}
      selected={picked.includes(e.name)}
      multiple={multiple}
      onChoose={() => choose(e.name)}
      onEdit={e.customId ? () => setEditing({ id: e.customId, name: e.name }) : undefined}
      onPreview={
        demoFor(e.name)
          ? () => {
              scrolled.current = scroller()?.scrollTop ?? 0;
              setPreview(e);
            }
          : undefined
      }
    />
  );

  return (
    // With a demo open, everything but the demo is hidden, not removed: the search, the filters
    // and what has been ticked are all still there on the way back.
    <div ref={listRef} className={cn("space-y-3", preview && "[&>*:not([data-preview])]:hidden")}>
      {preview ? (
        <div className="space-y-3" data-preview>
          <button
            type="button"
            onClick={() => setPreview(null)}
            className="pressable -ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-callout font-semibold text-ink-2"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
            All exercises
          </button>
          <div className="px-1">
            <h3 className="text-headline font-semibold">{preview.name}</h3>
            <p className="text-caption text-ink-2">{describeExercise(preview)}</p>
          </div>
          <ExerciseDemo key={preview.name} name={preview.name} inSheet />
        </div>
      ) : null}
      {note ? <p className="text-callout text-ink-2">{note}</p> : null}

      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input
          type="search"
          className="field !pl-11"
          value={query}
          maxLength={80}
          placeholder="Search exercises"
          aria-label="Search exercises"
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => {
            // A search starts from everything. A swap opens on one muscle group, and with that
            // still switched on the name being typed would only be looked for inside it.
            if (!query.trim() && e.target.value.trim()) {
              setGroup(null);
              setEquipment(null);
            }
            setQuery(e.target.value);
          }}
        />
      </div>

      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]" role="group" aria-label="Muscle group">
        <Chip selected={!group} onClick={() => setGroup(null)}>
          All muscles
        </Chip>
        {FILTER_GROUPS.map((g) => (
          <Chip key={g} selected={group === g} onClick={() => setGroup(group === g ? null : g)}>
            {GROUP_LABEL[g]}
          </Chip>
        ))}
      </div>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]" role="group" aria-label="Equipment">
        <Chip selected={!equipment} onClick={() => setEquipment(null)}>
          Any kit
        </Chip>
        {EQUIPMENT.map((k) => (
          <Chip key={k} selected={equipment === k} onClick={() => setEquipment(equipment === k ? null : k)}>
            {EQUIPMENT_LABEL[k]}
          </Chip>
        ))}
      </div>

      {recent.length > 0 ? (
        <section aria-label="From your workouts">
          <h3 className="px-1 pb-1 pt-1 text-caption font-semibold text-ink-3">From your workouts</h3>
          <ul className="overflow-hidden rounded-tile border border-line bg-fill">{recent.map((e) => row(e, "recent"))}</ul>
        </section>
      ) : null}

      <section aria-label="Exercises">
        <h3 className="px-1 pb-1 pt-1 text-caption font-semibold text-ink-3" aria-live="polite">
          {results.length === 1 ? "1 exercise" : `${results.length} exercises`}
        </h3>
        {results.length > 0 ? (
          <ul className="overflow-hidden rounded-tile border border-line bg-fill">{results.map((e) => row(e, "all"))}</ul>
        ) : (
          <p className="rounded-tile border border-line bg-fill px-4 py-5 text-callout text-ink-2">
            Nothing matches. Clear a filter, or add it as your own exercise.
          </p>
        )}
      </section>

      <Button className="w-full" onClick={() => setEditing({ name: exact ? "" : query.trim() })}>
        <Plus className="size-[18px]" aria-hidden="true" />
        <span className="truncate">{q && !exact ? `Create “${query.trim()}”` : "Create your own exercise"}</span>
      </Button>

      {multiple ? (
        <div className="sticky bottom-0 -mx-5 bg-[linear-gradient(to_top,var(--color-raised)_72%,transparent)] px-5 pt-5 shadow-[0_60px_0_0_var(--color-raised)]">
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            disabled={picked.length === 0}
            onClick={() => onSubmit(picked)}
          >
            {picked.length === 0
              ? "Tick the exercises to add"
              : `${submitLabel} ${picked.length} ${picked.length === 1 ? "exercise" : "exercises"}`}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function ExerciseRow({
  exercise,
  added,
  selected,
  multiple,
  onChoose,
  onEdit,
  onPreview,
}: {
  exercise: Exercise;
  added: boolean;
  selected: boolean;
  multiple: boolean;
  onChoose: () => void;
  onEdit?: () => void;
  /** Left out when the exercise has no demo. */
  onPreview?: () => void;
}) {
  return (
    <li className="flex items-center border-t border-line first:border-t-0">
      <button
        type="button"
        onClick={onChoose}
        disabled={added}
        role={multiple ? "checkbox" : undefined}
        aria-checked={multiple ? selected : undefined}
        className="pressable flex min-h-[60px] min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left active:bg-fill-strong disabled:opacity-50"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-semibold">{exercise.name}</span>
          <span className="block truncate text-caption text-ink-2">
            {describeExercise(exercise)}
            {exercise.customId ? " · Yours" : ""}
          </span>
        </span>
        {added ? (
          <span className="shrink-0 text-caption font-semibold text-ink-2">Added</span>
        ) : multiple ? (
          <span
            aria-hidden="true"
            className={cn(
              "grid size-7 shrink-0 place-items-center rounded-full border-2",
              selected ? "border-accent bg-accent text-on-accent" : "border-line-strong text-transparent",
            )}
          >
            <Check className="size-4" strokeWidth={3} />
          </span>
        ) : null}
      </button>
      {onPreview ? (
        <IconButton
          label={`See how to do ${exercise.name}`}
          onClick={onPreview}
          className="mr-2 border-transparent bg-transparent text-ink-2"
        >
          <Play className="size-[18px]" aria-hidden="true" />
        </IconButton>
      ) : null}
      {onEdit ? (
        <IconButton
          label={`Edit ${exercise.name}`}
          onClick={onEdit}
          className="mr-2 border-transparent bg-transparent text-ink-2"
        >
          <Pencil className="size-[18px]" aria-hidden="true" />
        </IconButton>
      ) : null}
    </li>
  );
}

/** Add or edit one of the user's own exercises: a name, where a set counts, and how it's logged. */
export function CustomExerciseForm({
  initial,
  lockName,
  onBack,
  onSaved,
}: {
  initial: Partial<CustomExerciseDraft>;
  /** Tagging an exercise that's already in use: its name can't change. */
  lockName?: boolean;
  onBack?: () => void;
  /** `created` is false after an edit or a delete. */
  onSaved: (name: string, created: boolean) => void;
}) {
  const { saveCustomExercise, deleteCustomExercise } = useStore();
  const [name, setName] = useState(initial.name ?? "");
  const [muscle, setMuscle] = useState<Muscle | null>(initial.muscle ?? null);
  const [group, setGroup] = useState<Group | null>(initial.muscle ? MUSCLE_GROUP[initial.muscle] : null);
  const [equipment, setEquipment] = useState<Equipment | null>(initial.equipment ?? null);
  const [bodyweight, setBodyweight] = useState(initial.bodyweight ?? false);
  const [timed, setTimed] = useState(initial.timed ?? false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const ready = name.trim().length > 0 && muscle !== null && equipment !== null;

  async function save() {
    if (!ready || !muscle || !equipment) return;
    setSaving(true);
    const ok = await saveCustomExercise({ id: initial.id, name, muscle, equipment, bodyweight, timed });
    setSaving(false);
    if (ok) {
      haptic("success");
      onSaved(name.trim(), !initial.id);
    }
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="pressable -ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-callout font-semibold text-ink-2"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
          All exercises
        </button>
      ) : null}

      <div>
        <FieldLabel htmlFor="custom-exercise-name">Name</FieldLabel>
        <input
          id="custom-exercise-name"
          className="field"
          value={name}
          maxLength={80}
          placeholder="Sled push"
          autoComplete="off"
          enterKeyHint="done"
          // History is stored under the name, so a rename would cut an exercise off from its past.
          disabled={Boolean(initial.id) || lockName}
          onChange={(e) => setName(e.target.value)}
        />
        {initial.id || lockName ? (
          <p className="px-1 pt-2 text-caption text-ink-3">The name stays fixed so its history stays attached.</p>
        ) : null}
      </div>

      <div>
        <p className="px-1 pb-2 text-callout font-medium text-ink-2">Main muscle</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Muscle group">
          {FILTER_GROUPS.map((g) => (
            <Chip
              key={g}
              selected={group === g}
              onClick={() => {
                setGroup(g);
                const options = musclesIn(g);
                setMuscle(options.length === 1 ? options[0] : muscle && MUSCLE_GROUP[muscle] === g ? muscle : null);
              }}
            >
              {GROUP_LABEL[g]}
            </Chip>
          ))}
        </div>
        {group && musclesIn(group).length > 1 ? (
          <div className="flex flex-wrap gap-2 pt-2" role="group" aria-label={`Part of ${GROUP_LABEL[group]}`}>
            {musclesIn(group).map((m) => (
              <Chip key={m} selected={muscle === m} onClick={() => setMuscle(m)}>
                {MUSCLE_LABEL[m]}
              </Chip>
            ))}
          </div>
        ) : null}
      </div>

      <div>
        <p className="px-1 pb-2 text-callout font-medium text-ink-2">Equipment</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Equipment">
          {EQUIPMENT.map((k) => (
            <Chip key={k} selected={equipment === k} onClick={() => setEquipment(k)}>
              {EQUIPMENT_LABEL[k]}
            </Chip>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <ToggleRow
          label="Bodyweight"
          hint="No weight to enter."
          checked={bodyweight}
          onChange={setBodyweight}
        />
        <ToggleRow
          label="Timed hold"
          hint="Logged in seconds instead of reps."
          checked={timed}
          onChange={setTimed}
        />
      </div>

      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={!ready} loading={saving}>
        {initial.id ? "Save changes" : "Save exercise"}
      </Button>

      {initial.id ? (
        confirmDelete ? (
          <div className="space-y-3 rounded-tile border border-line bg-fill p-4">
            <p className="text-callout text-ink-2">
              Delete {name} from your exercises? Sets already logged for it stay in your history.
            </p>
            <div className="flex gap-2">
              <Button
                variant="danger"
                size="sm"
                className="flex-1"
                onClick={async () => {
                  if (initial.id && (await deleteCustomExercise(initial.id))) onSaved(name, false);
                }}
              >
                Delete
              </Button>
              <Button variant="ghost" size="sm" className="flex-1" onClick={() => setConfirmDelete(false)}>
                Keep
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="ghost" className="w-full text-danger" onClick={() => setConfirmDelete(true)}>
            Delete exercise
          </Button>
        )
      ) : null}
    </form>
  );
}
