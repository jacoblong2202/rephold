"use client";

import { AnimatePresence } from "framer-motion";
import { ChevronDown, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip, FieldLabel, Segmented, ToggleRow, WeekdayPicker } from "@/components/ui/controls";
import { Unfold } from "@/components/ui/motion";
import { cn } from "@/lib/cn";
import type { Habit } from "@/lib/day";
import { haptic } from "@/lib/haptics";
import { SUPPLEMENTS } from "@/lib/onboarding";
import { useStore } from "@/lib/store";

type TimeOfDay = "morning" | "afternoon" | "evening" | "anytime";

export type Editing = { mode: "new" } | { mode: "edit"; habit: Habit };

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

/** Taking a supplement is a habit like any other, so they share one list. */
const SUGGESTIONS = [
  "10,000 steps",
  "Creatine",
  "2 litres of water",
  "Stretch 10 min",
  "Vitamin D",
  "In bed by 11",
  "Omega-3",
  "Magnesium",
  "No phone in bed",
  "Multivitamin",
];

/** Suggestions that are better counted than ticked arrive with their numbers filled in. */
const COUNTED: Record<string, { target: string; unit: string; step: string }> = {
  "10,000 steps": { target: "10000", unit: "steps", step: "1000" },
  "2 litres of water": { target: "2000", unit: "ml", step: "250" },
};

/** A whole number of at least 1 from a text field, or null. */
const whole = (text: string) => {
  const n = Number(text.replace(/[,\s]/g, ""));
  return text.trim() !== "" && Number.isInteger(n) && n >= 1 && n <= 1_000_000 ? n : null;
};

const TIMES: { value: TimeOfDay; label: string }[] = [
  { value: "morning", label: "Morning" },
  { value: "afternoon", label: "Midday" },
  { value: "evening", label: "Evening" },
  { value: "anytime", label: "Any" },
];

export function HabitForm({
  editing,
  onClose,
  existing,
}: {
  editing: Editing;
  onClose: () => void;
  existing: Habit[];
}) {
  const { addHabit, updateHabit, deleteHabit } = useStore();
  const habit = editing.mode === "edit" ? editing.habit : null;
  const [name, setName] = useState(habit?.name ?? "");
  const [dose, setDose] = useState(habit?.dose ?? "");
  const [weekdays, setWeekdays] = useState<number[]>(habit?.weekdays ?? EVERY_DAY);
  const [time, setTime] = useState<TimeOfDay>((habit?.time_of_day as TimeOfDay) ?? "anytime");
  const [active, setActive] = useState(habit?.active ?? true);
  const [mode, setMode] = useState<"tick" | "count">(habit?.target != null ? "count" : "tick");
  const [target, setTarget] = useState(habit?.target != null ? String(habit.target) : "");
  const [unit, setUnit] = useState(habit?.unit ?? "");
  const [step, setStep] = useState(habit?.step != null ? String(habit.step) : "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  // A new habit needs only a name. The rest starts out of the way, set to every day and one tick.
  const [more, setMore] = useState(habit !== null);
  const [added, setAdded] = useState<string[]>([]);

  const trimmed = name.trim();
  const taken = new Set(existing.map((h) => h.name.toLowerCase()));
  const suggestions = SUGGESTIONS.filter((s) => !taken.has(s.toLowerCase()));
  const goal = whole(target);
  // Left empty, one tap logs the whole target.
  const each = step.trim() === "" ? goal : whole(step);
  const counts = mode === "count";
  const countReady = !counts || (goal !== null && each !== null && each <= goal);
  const ready = trimmed.length > 0 && weekdays.length > 0 && countReady;

  /** One tap adds a suggestion as it stands. The sheet stays open for the next one. */
  const quickAdd = (suggestion: string) => {
    const preset = COUNTED[suggestion];
    haptic("success");
    void addHabit({
      name: suggestion,
      kind: "habit",
      // Supplements start the day, as they do at sign-up.
      time_of_day: SUPPLEMENTS.includes(suggestion) ? "morning" : "anytime",
      weekdays: EVERY_DAY,
      dose: null,
      target: preset ? Number(preset.target) : null,
      unit: preset?.unit ?? null,
      step: preset ? Number(preset.step) : null,
    });
    setAdded((list) => [...list, suggestion]);
  };

  const summary = [
    weekdays.length === 7 ? "Every day" : `${weekdays.length} ${weekdays.length === 1 ? "day" : "days"} a week`,
    counts ? "Counted" : "One tick",
    TIMES.find((t) => t.value === time)?.label === "Any" ? "Any time" : TIMES.find((t) => t.value === time)?.label,
  ].join(" · ");

  function save() {
    if (!ready) return;
    const fields = {
      name: trimmed,
      kind: habit?.kind ?? "habit",
      time_of_day: time,
      weekdays: [...weekdays].sort(),
      dose: dose.trim() || null,
      target: counts ? goal : null,
      unit: counts ? unit.trim() || null : null,
      step: counts ? each : null,
    };
    if (habit) void updateHabit(habit.id, { ...fields, active });
    else void addHabit(fields);
    onClose();
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div>
        <FieldLabel htmlFor="habit-name">Name</FieldLabel>
        <input
          id="habit-name"
          className="field"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          placeholder="Walk, creatine, stretch"
          enterKeyHint="done"
          autoComplete="off"
        />
      </div>

      {!habit && suggestions.length > 0 ? (
        <div>
          <p className="px-1 pb-2 text-callout font-medium text-ink-2">Or add one with a tap</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.slice(0, 7).map((s) => (
              <Chip key={s} onClick={() => quickAdd(s)}>
                <Plus className="size-4" aria-hidden="true" />
                {s}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
      {!habit ? (
        <p className="sr-only" role="status">
          {added.length > 0 ? `${added[added.length - 1]} added` : ""}
        </p>
      ) : null}

      {!habit ? (
        <button
          type="button"
          aria-expanded={more}
          onClick={() => {
            haptic("selection");
            setMore((m) => !m);
          }}
          className="pressable flex min-h-[52px] w-full items-center gap-3 rounded-control border border-line bg-fill px-4 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-callout font-semibold">Days, time and counting</span>
            <span className="block truncate text-caption text-ink-3">{summary}</span>
          </span>
          <ChevronDown
            className={cn("size-5 shrink-0 text-ink-3 transition-transform duration-200", more && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      ) : null}

      <AnimatePresence initial={false}>
        {more ? (
          <Unfold key="more" className="space-y-5">
            <div className="space-y-3">
              <div>
                <p className="px-1 pb-2 text-callout font-medium text-ink-2">How it&apos;s tracked</p>
                <Segmented
                  label="How it's tracked"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: "tick", label: "One tick" },
                    { value: "count", label: "Count to a target" },
                  ]}
                />
              </div>
              {counts ? (
                <div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <FieldLabel htmlFor="habit-target">Target</FieldLabel>
                      <input
                        id="habit-target"
                        className="field num"
                        inputMode="numeric"
                        value={target}
                        maxLength={9}
                        onChange={(e) => setTarget(e.target.value)}
                        placeholder="2000"
                        autoComplete="off"
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="habit-unit">Unit</FieldLabel>
                      <input
                        id="habit-unit"
                        className="field"
                        value={unit}
                        maxLength={12}
                        onChange={(e) => setUnit(e.target.value)}
                        placeholder="ml"
                        autoComplete="off"
                        autoCapitalize="none"
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="habit-step">Each tap</FieldLabel>
                      <input
                        id="habit-step"
                        className="field num"
                        inputMode="numeric"
                        value={step}
                        maxLength={9}
                        onChange={(e) => setStep(e.target.value)}
                        placeholder="250"
                        autoComplete="off"
                      />
                    </div>
                  </div>
                  <p className="px-1 pt-2 text-caption text-ink-3" aria-live="polite">
                    {goal === null
                      ? "Give the target as a whole number."
                      : each === null || each > goal
                        ? "Each tap adds a whole number, no bigger than the target."
                        : `Each tap adds ${each.toLocaleString("en-GB")}${unit.trim() ? ` ${unit.trim()}` : ""}. It's done for the day at ${goal.toLocaleString("en-GB")}.`}
                  </p>
                </div>
              ) : (
                <div>
                  <FieldLabel htmlFor="habit-dose">Amount (optional)</FieldLabel>
                  <input
                    id="habit-dose"
                    className="field"
                    value={dose}
                    maxLength={24}
                    onChange={(e) => setDose(e.target.value)}
                    placeholder="5 g, 2 capsules"
                    enterKeyHint="done"
                    autoComplete="off"
                  />
                </div>
              )}
            </div>

            <div>
              <p className="px-1 pb-2 text-callout font-medium text-ink-2">Days</p>
              <WeekdayPicker value={weekdays} onChange={setWeekdays} label="Days" />
              <p className="px-1 pt-2 text-caption text-ink-3" aria-live="polite">
                {weekdays.length === 0
                  ? "Pick at least one day."
                  : weekdays.length === 7
                    ? "Every day."
                    : "It only counts towards the day on these days."}
              </p>
            </div>

            <div>
              <p className="px-1 pb-2 text-callout font-medium text-ink-2">Time of day</p>
              <Segmented label="Time of day" value={time} onChange={setTime} options={TIMES} />
            </div>
          </Unfold>
        ) : null}
      </AnimatePresence>

      {habit ? (
        <ToggleRow
          label="Show on Today"
          hint="Pause it without losing its history."
          checked={active}
          onChange={setActive}
        />
      ) : null}

      <div className="space-y-2 pt-1">
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={!ready}>
          {habit ? "Save" : "Add habit"}
        </Button>
        {!habit && added.length > 0 ? (
          <Button variant="ghost" className="w-full" onClick={onClose}>
            Done
          </Button>
        ) : null}
        {habit ? (
          confirmDelete ? (
            <div className="flex gap-2">
              <Button
                variant="danger"
                className="flex-1"
                onClick={() => {
                  void deleteHabit(habit.id);
                  onClose();
                }}
              >
                Delete and its history
              </Button>
              <Button variant="ghost" className="flex-1" onClick={() => setConfirmDelete(false)}>
                Keep
              </Button>
            </div>
          ) : (
            <Button variant="ghost" className="w-full text-danger" onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          )
        ) : null}
      </div>
    </form>
  );
}
