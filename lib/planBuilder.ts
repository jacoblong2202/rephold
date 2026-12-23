/**
 * The plan builder: fixed rules that turn five answers into a week of workouts.
 * No model, no personalisation beyond the answers. Every result is editable afterwards.
 */
import { WEEK_ORDER } from "./dates";
import { findExercise, type Equipment, type Exercise } from "./exercises";
import type { WorkoutDraft } from "./store";

export type Goal = "muscle" | "strength" | "general";
export type Experience = "new" | "regular";
export type Minutes = 30 | 45 | 60 | 75;
/** What someone can own. Bodyweight needs nothing, so it isn't on the list. */
export type Kit = Exclude<Equipment, "bodyweight"> | "bench";

export type PlanAnswers = {
  goal: Goal;
  kit: Kit[];
  /** Weekdays, 0 = Sunday. One to six of them. */
  days: number[];
  experience: Experience;
  minutes: Minutes;
};

export const MAX_DAYS = 6;

export const GOALS: { value: Goal; label: string; hint: string }[] = [
  { value: "muscle", label: "Build muscle", hint: "Moderate weight, sets of 8 to 12" },
  { value: "strength", label: "Get stronger", hint: "Heavy sets of 5, longer rests" },
  { value: "general", label: "General fitness", hint: "A bit of everything, shorter rests" },
];

export const KIT: { value: Kit; label: string }[] = [
  { value: "barbell", label: "Barbell" },
  { value: "dumbbell", label: "Dumbbells" },
  { value: "bench", label: "Bench" },
  { value: "kettlebell", label: "Kettlebell" },
  { value: "machine", label: "Machines" },
  { value: "cable", label: "Cables" },
  { value: "bar", label: "Pull-up bar" },
  { value: "rings", label: "Rings" },
  { value: "band", label: "Bands" },
];

export const KIT_PRESETS: { label: string; kit: Kit[] }[] = [
  { label: "Full gym", kit: ["barbell", "dumbbell", "bench", "kettlebell", "machine", "cable", "bar"] },
  { label: "Dumbbells and bench", kit: ["dumbbell", "bench"] },
  { label: "Bodyweight only", kit: [] },
];

export const sameKit = (a: Kit[], b: Kit[]) => a.length === b.length && a.every((k) => b.includes(k));

export const DEFAULT_ANSWERS: PlanAnswers = {
  goal: "muscle",
  kit: KIT_PRESETS[0].kit,
  days: [1, 3, 5],
  experience: "new",
  minutes: 45,
};

// ── what goes in a session ──────────────────────────────────────────────

type Slot =
  | "squat"
  | "hinge"
  | "lunge"
  | "hpush"
  | "vpush"
  | "hpull"
  | "vpull"
  | "chest"
  | "side_delt"
  | "rear_delt"
  | "biceps"
  | "triceps"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "calves"
  | "core"
  | "core_side";

/** The big multi-joint lifts: they get the heavier sets and the longer rests. */
const COMPOUND: Slot[] = ["squat", "hinge", "hpush", "vpush", "hpull", "vpull"];

/** For each slot, exercises in order of preference. The first one the kit allows is used. */
export const CANDIDATES: Record<Slot, string[]> = {
  squat: [
    "Back squat",
    "Leg press",
    "Goblet squat",
    "Kettlebell goblet squat",
    "Hack squat",
    "Smith machine squat",
    "Front squat",
    "Band squat",
    "Ring-assisted pistol squat",
    "Bodyweight squat",
  ],
  hinge: [
    "Romanian deadlift",
    "Deadlift",
    "Dumbbell Romanian deadlift",
    "Kettlebell deadlift",
    "Back extension",
    "Kettlebell swing",
    "Band Romanian deadlift",
    "Band good morning",
    "Ring hamstring curl",
    "Glute bridge",
    "Single-leg glute bridge",
  ],
  lunge: [
    "Bulgarian split squat",
    "Reverse lunge",
    "Lunge",
    "Kettlebell reverse lunge",
    "Band split squat",
    "Bodyweight lunge",
    "Bodyweight Bulgarian split squat",
    "Split squat",
  ],
  hpush: [
    "Bench press",
    "Dumbbell bench press",
    "Incline dumbbell press",
    "Machine chest press",
    "Incline bench press",
    "Dumbbell floor press",
    "Kettlebell floor press",
    "Ring push-up",
    "Band push-up",
    "Push-up",
    "Decline push-up",
    "Wide push-up",
  ],
  vpush: [
    "Overhead press",
    "Dumbbell shoulder press",
    "Machine shoulder press",
    "Kettlebell press",
    "Arnold press",
    "Band overhead press",
    "Pike push-up",
  ],
  hpull: [
    "Barbell row",
    "Seated cable row",
    "Dumbbell row",
    "Machine row",
    "Chest-supported row",
    "Kettlebell row",
    "Ring row",
    "Inverted row",
    "Band row",
    "Band bent-over row",
    "Superman",
  ],
  vpull: [
    "Pull-up",
    "Lat pulldown",
    "Chin-up",
    "Assisted pull-up",
    "Ring pull-up",
    "Band-assisted pull-up",
    "Negative pull-up",
    "Band lat pulldown",
    "Close-grip pulldown",
  ],
  chest: ["Cable fly", "Pec deck", "Dumbbell fly", "Ring fly", "Band fly", "Wide push-up", "Incline push-up"],
  side_delt: ["Lateral raise", "Cable lateral raise", "Band lateral raise", "Kettlebell halo"],
  rear_delt: ["Face pull", "Reverse pec deck", "Rear delt fly", "Ring face pull", "Band face pull", "Band pull-apart"],
  biceps: [
    "Biceps curl",
    "Dumbbell curl",
    "Cable curl",
    "Hammer curl",
    "Kettlebell curl",
    "Ring curl",
    "Band curl",
    "Band hammer curl",
  ],
  triceps: [
    "Triceps pushdown",
    "Skull crusher",
    "Overhead triceps extension",
    "Kettlebell overhead triceps extension",
    "Band pushdown",
    "Ring triceps extension",
    "Diamond push-up",
    "Bench dip",
  ],
  quads: ["Leg extension", "Leg press", "Goblet squat", "Step-up", "Bodyweight step-up", "Jump squat", "Wall sit"],
  hamstrings: [
    "Leg curl",
    "Seated leg curl",
    "Ring hamstring curl",
    "Band leg curl",
    "Single-leg Romanian deadlift",
    "Single-leg kettlebell deadlift",
    "Hamstring walkout",
  ],
  glutes: [
    "Hip thrust",
    "Dumbbell hip thrust",
    "Cable pull-through",
    "Kettlebell sumo deadlift",
    "Band glute bridge",
    "Single-leg glute bridge",
    "Glute bridge",
  ],
  calves: [
    "Calf raise",
    "Seated calf raise",
    "Dumbbell calf raise",
    "Kettlebell calf raise",
    "Band calf raise",
    "Single-leg calf raise",
    "Bodyweight calf raise",
  ],
  core: ["Plank", "Hanging knee raise", "Cable crunch", "Dead bug", "Ring plank", "Crunch", "Lying leg raise"],
  core_side: [
    "Side plank",
    "Pallof press",
    "Band Pallof press",
    "Kettlebell Russian twist",
    "Russian twist",
    "Bicycle crunch",
  ],
};

/** Kit an exercise needs beyond what the library lists for it. */
const ALSO_NEEDS: Record<string, Kit[]> = { "Band-assisted pull-up": ["band"] };

type Day = "full_a" | "full_b" | "upper" | "lower" | "push" | "pull" | "legs";

/** Slots in priority order. A shorter session keeps the front of the list. */
const DAY_SLOTS: Record<Day, Slot[]> = {
  full_a: ["squat", "hpush", "hpull", "hinge", "vpush", "core", "biceps", "triceps"],
  full_b: ["hinge", "vpush", "vpull", "lunge", "hpush", "core_side", "side_delt", "calves"],
  upper: ["hpush", "hpull", "vpush", "vpull", "side_delt", "biceps", "triceps", "rear_delt"],
  lower: ["squat", "hinge", "lunge", "hamstrings", "calves", "core", "quads", "glutes"],
  push: ["hpush", "vpush", "hpush", "side_delt", "triceps", "chest", "triceps", "core"],
  pull: ["vpull", "hpull", "rear_delt", "biceps", "hpull", "core_side", "biceps", "vpull"],
  legs: ["squat", "hinge", "lunge", "hamstrings", "calves", "quads", "core", "glutes"],
};

const DAY_NAME: Record<Day, string> = {
  full_a: "Full body A",
  full_b: "Full body B",
  upper: "Upper",
  lower: "Lower",
  push: "Push",
  pull: "Pull",
  legs: "Legs",
};

/** How the week is split for each number of training days. */
const SPLITS: Record<number, Day[]> = {
  1: ["full_a"],
  2: ["full_a", "full_b"],
  3: ["full_a", "full_b", "full_a"],
  4: ["upper", "lower", "upper", "lower"],
  5: ["push", "pull", "legs", "upper", "lower"],
  6: ["push", "pull", "legs", "push", "pull", "legs"],
};

export const SPLIT_NAME: Record<number, string> = {
  1: "One full-body session",
  2: "Two full-body sessions",
  3: "Full body, three times",
  4: "Upper and lower, twice each",
  5: "Push, pull, legs, then upper and lower",
  6: "Push, pull, legs, twice each",
};

const MIN_EXERCISES = 3;

type Dose = { sets: number; reps: number; rest: number };
const DOSE: Record<Goal, Record<Experience, { compound: Dose; accessory: Dose }>> = {
  strength: {
    new: { compound: { sets: 3, reps: 5, rest: 180 }, accessory: { sets: 2, reps: 8, rest: 90 } },
    regular: { compound: { sets: 4, reps: 5, rest: 180 }, accessory: { sets: 3, reps: 8, rest: 90 } },
  },
  muscle: {
    new: { compound: { sets: 3, reps: 8, rest: 120 }, accessory: { sets: 2, reps: 12, rest: 75 } },
    regular: { compound: { sets: 4, reps: 8, rest: 120 }, accessory: { sets: 3, reps: 12, rest: 75 } },
  },
  general: {
    new: { compound: { sets: 2, reps: 10, rest: 90 }, accessory: { sets: 2, reps: 12, rest: 60 } },
    regular: { compound: { sets: 3, reps: 10, rest: 90 }, accessory: { sets: 2, reps: 15, rest: 60 } },
  },
};

// ── building ────────────────────────────────────────────────────────────

function usable(exercise: Exercise, kit: Kit[]): boolean {
  if (exercise.equipment !== "bodyweight" && !kit.includes(exercise.equipment)) return false;
  if (exercise.bench && !kit.includes("bench")) return false;
  return (ALSO_NEEDS[exercise.name] ?? []).every((k) => kit.includes(k));
}

/**
 * The first candidate the kit allows that isn't already in this workout. Beginners
 * get simple movements where one exists; nobody is handed an advanced one. `avoid`
 * holds what the sibling workout used, so A and B days differ when they can.
 */
function pick(slot: Slot, answers: PlanAnswers, used: Set<string>, avoid: Set<string>): Exercise | null {
  const open = CANDIDATES[slot]
    .map((name) => findExercise(name))
    .filter((e): e is Exercise => e !== null && e.level < 3 && usable(e, answers.kit) && !used.has(e.name));
  const pool = answers.experience === "new" && open.some((e) => e.level === 1) ? open.filter((e) => e.level === 1) : open;
  return pool.find((e) => !avoid.has(e.name)) ?? pool[0] ?? null;
}

function dose(exercise: Exercise, slot: Slot, answers: PlanAnswers): Dose {
  const table = DOSE[answers.goal][answers.experience];
  const base = COMPOUND.includes(slot) ? table.compound : table.accessory;
  if (exercise.timed) {
    return { sets: table.accessory.sets, reps: answers.experience === "new" ? 30 : 45, rest: 60 };
  }
  // Five push-ups isn't a strength set: unloaded movements work in higher reps.
  return exercise.bodyweight ? { ...base, reps: Math.max(base.reps, 8), rest: Math.min(base.rest, 90) } : base;
}

/** Days in Monday-first order, capped at six. */
export const orderedDays = (days: number[]) =>
  WEEK_ORDER.filter((d) => days.includes(d)).slice(0, MAX_DAYS) as number[];

export function buildPlan(answers: PlanAnswers): WorkoutDraft[] {
  const days = orderedDays(answers.days);
  const split = SPLITS[days.length];
  if (!split) return [];
  const workouts = new Map<Day, WorkoutDraft>();
  const usedByFamily = new Map<string, Set<string>>();

  split.forEach((day, i) => {
    const existing = workouts.get(day);
    if (existing) {
      existing.weekdays.push(days[i]);
      return;
    }
    // "full_a" and "full_b" are one family: B steers away from what A picked.
    const family = day.split("_")[0];
    const avoid = usedByFamily.get(family) ?? new Set<string>();
    const used = new Set<string>();
    const exercises: WorkoutDraft["exercises"] = [];
    for (const slot of DAY_SLOTS[day]) {
      const exercise = pick(slot, answers, used, avoid);
      if (!exercise) continue;
      const d = dose(exercise, slot, answers);
      const next = {
        name: exercise.name,
        target_sets: d.sets,
        target_reps: d.reps,
        rest_seconds: d.rest,
        bodyweight: exercise.bodyweight,
      };
      // The session length is the budget: stop adding once the next one would overrun it.
      if (exercises.length >= MIN_EXERCISES && rawMinutes([...exercises, next]) > answers.minutes) break;
      used.add(exercise.name);
      exercises.push(next);
    }
    usedByFamily.set(family, new Set([...avoid, ...used]));
    const lone = day === "full_a" && !split.includes("full_b");
    workouts.set(day, { name: lone ? "Full body" : DAY_NAME[day], weekdays: [days[i]], exercises });
  });

  return [...workouts.values()].filter((w) => w.exercises.length > 0);
}

/** Rough length of a workout: about 40 seconds a set plus the rests between them, and a short warm-up. */
function rawMinutes(exercises: WorkoutDraft["exercises"]): number {
  const seconds = exercises.reduce(
    (sum, e) => sum + e.target_sets * 40 + (e.target_sets - 1) * (e.rest_seconds ?? 90) + 60,
    4 * 60,
  );
  return seconds / 60;
}

/** The same, to the nearest five minutes, for showing. */
export const estimateMinutes = (exercises: WorkoutDraft["exercises"]) =>
  Math.max(5, Math.round(rawMinutes(exercises) / 5) * 5);
