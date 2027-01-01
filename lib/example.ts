import type { Row } from "./database.types";
import { addDays, fromISO, weekdayOf, weekStart } from "./dates";
import type { DayStatus, Habit, Workout } from "./day";
import { findExercise, type Exercise } from "./exercises";
import type { FoodDay } from "./overview";
import type { ProgressSession } from "./progress";
import type { AppData } from "./store";

/**
 * Example history for the tutorial. A new account has a plan and nothing logged, so
 * every page would be empty while it is being explained. This fills them with nine
 * weeks that look like the person's own plan in use.
 *
 * It is made on the phone and only ever shown: nothing here is saved, sent or kept,
 * and it is gone the moment the tutorial ends.
 */

const DAYS = 63;
/** Days ago with little done. The first is covered by a freeze, so the streak runs through it. */
const FROZEN = 9;
const MISSED = new Set([FROZEN, 17, 18, 26, 40, 41, 52]);

export type ExampleSession = ProgressSession & { workout_id: string };

export type Example = {
  data: AppData;
  /** Every example workout with its sets, newest first, as Progress and Training load them. */
  sessions: ExampleSession[];
  /** Food summed per day, oldest first. */
  food: FoodDay[];
};

/** Nothing logged yet: the account is as setup left it. */
export function hasNoHistory(data: AppData): boolean {
  return (
    data.sessions.length === 0 &&
    data.proteinLogs.length === 0 &&
    data.habitLogs.length === 0 &&
    data.bodyWeights.length <= 1 &&
    !data.days.some((d) => d.complete || d.freeze_used)
  );
}

/** The same number for the same seed every time, so a rebuild changes nothing on screen. */
function chance(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const at = (date: string, hour: number, minute = 0) => {
  const d = fromISO(date);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

const LEGS = new Set(["quads", "hamstrings", "glutes", "calves", "adductors"]);

/** A believable starting weight and jump for an exercise, from what it is done with. */
function loadFor(exercise: Exercise | null): { start: number; step: number } {
  if (!exercise) return { start: 20, step: 2.5 };
  if (exercise.bodyweight || exercise.timed) return { start: 0, step: 0 };
  const legs = LEGS.has(exercise.muscle);
  switch (exercise.equipment) {
    case "barbell":
      return { start: legs ? 60 : 40, step: 2.5 };
    case "machine":
      return { start: legs ? 80 : 35, step: legs ? 5 : 2.5 };
    case "dumbbell":
      return { start: legs ? 16 : 12, step: 1 };
    case "kettlebell":
      return { start: 16, step: 2 };
    case "cable":
      return { start: 20, step: 2.5 };
    default:
      return { start: 0, step: 0 };
  }
}

const SAMPLE_WORKOUTS: { name: string; weekdays: number[]; exercises: [string, number, number][] }[] = [
  {
    name: "Upper body",
    weekdays: [1, 4],
    exercises: [
      ["Bench press", 4, 8],
      ["Barbell row", 3, 8],
      ["Overhead press", 3, 8],
      ["Biceps curl", 3, 12],
    ],
  },
  {
    name: "Lower body",
    weekdays: [2, 5],
    exercises: [
      ["Back squat", 4, 6],
      ["Romanian deadlift", 3, 8],
      ["Leg press", 3, 12],
      ["Calf raise", 3, 15],
    ],
  },
];

const SAMPLE_HABITS: Pick<Habit, "name" | "kind" | "time_of_day" | "target" | "unit" | "step">[] = [
  { name: "Creatine", kind: "supplement", time_of_day: "morning", target: null, unit: null, step: null },
  { name: "10,000 steps", kind: "habit", time_of_day: "anytime", target: 10000, unit: "steps", step: 1000 },
  { name: "In bed by 11", kind: "habit", time_of_day: "evening", target: null, unit: null, step: null },
];

const MEALS: [string, number][] = [
  ["Greek yoghurt, oats and berries", 0.27],
  ["Chicken, rice and broccoli", 0.36],
  ["Salmon, potatoes and greens", 0.37],
];

function sampleWorkouts(userId: string, today: string): Workout[] {
  return SAMPLE_WORKOUTS.map((w, position) => {
    const id = `example-workout-${position}`;
    return {
      id,
      user_id: userId,
      name: w.name,
      weekdays: w.weekdays,
      position,
      created_at: at(addDays(today, -DAYS), 9, position),
      exercises: w.exercises.map(([name, target_sets, target_reps], i) => ({
        id: `${id}-${i}`,
        workout_id: id,
        user_id: userId,
        name,
        target_sets,
        target_reps,
        position: i,
        rest_seconds: 90,
        bodyweight: false,
      })),
    };
  });
}

function sampleHabits(userId: string, today: string): Habit[] {
  return SAMPLE_HABITS.map((h, position) => ({
    ...h,
    id: `example-habit-${position}`,
    user_id: userId,
    active: true,
    dose: null,
    position,
    start_date: addDays(today, -DAYS),
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    created_at: at(addDays(today, -DAYS), 9, position),
  }));
}

export function buildExample(real: AppData, today: string): Example {
  const userId = real.userId;
  const first = addDays(today, -(DAYS - 1));
  const since = addDays(weekStart(today), -7);

  const workouts = real.workouts.some((w) => w.exercises.length > 0) ? real.workouts : sampleWorkouts(userId, today);
  // Their own habits, as if added at the start. A habit added today has no past to show.
  const habits: Habit[] = (real.habits.some((h) => h.active) ? real.habits : sampleHabits(userId, today)).map((h) => ({
    ...h,
    start_date: h.start_date < first ? h.start_date : first,
  }));

  // ── training ──────────────────────────────────────────────────────────
  const sessions: ExampleSession[] = [];
  for (let ago = DAYS - 1; ago >= 1; ago--) {
    if (MISSED.has(ago)) continue;
    const date = addDays(today, -ago);
    const week = Math.floor((DAYS - 1 - ago) / 7);
    for (const workout of workouts) {
      if (!workout.weekdays.includes(weekdayOf(date)) || workout.exercises.length === 0) continue;
      const id = `example-session-${ago}-${workout.id}`;
      sessions.push({
        id,
        workout_id: workout.id,
        workout_name: workout.name,
        date,
        completed_at: at(date, 18, 50),
        set_logs: workout.exercises.flatMap((e, i) => {
          const { start, step } = loadFor(findExercise(e.name, real.customExercises));
          const weight = e.bodyweight ? 0 : start + step * Math.floor((week + (i % 2)) / 2);
          return Array.from({ length: e.target_sets }, (_, set) => ({
            exercise_name: e.name,
            set_number: set + 1,
            // The last set of a heavier week often falls a rep short.
            reps: Math.max(1, e.target_reps - (set === e.target_sets - 1 && week % 2 === 1 ? 1 : 0)),
            weight_kg: weight,
            band: null,
          }));
        }),
      });
    }
  }
  sessions.reverse();
  const recentSessions: Row<"workout_sessions">[] = sessions
    .filter((s) => s.date >= since)
    .map((s) => ({
      id: s.id,
      user_id: userId,
      workout_id: s.workout_id,
      workout_name: s.workout_name,
      date: s.date,
      started_at: at(s.date, 18),
      completed_at: s.completed_at,
      plan: null,
    }))
    .reverse();

  // ── food ──────────────────────────────────────────────────────────────
  const { profile } = real;
  const protein = profile.protein_target_g;
  const calories = profile.calorie_target ?? 2200;
  const fat = profile.fat_target_g ?? Math.round((calories * 0.3) / 9);
  const carbs = profile.carbs_target_g ?? Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));

  const proteinLogs: Row<"protein_logs">[] = [];
  const food: FoodDay[] = [];
  for (let ago = DAYS - 1; ago >= 0; ago--) {
    const date = addDays(today, -ago);
    const share = MISSED.has(ago) ? 0.55 + chance(ago) * 0.1 : 0.93 + chance(ago) * 0.12;
    const proteinShare = MISSED.has(ago) ? 0.5 + chance(ago + 100) * 0.15 : 0.92 + chance(ago + 100) * 0.16;
    // Today is part of the way through: breakfast and lunch are in.
    const meals = ago === 0 ? MEALS.slice(0, 2) : MEALS;
    const day: FoodDay = { date, calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, entries: 0, with_calories: 0 };
    meals.forEach(([label, part], i) => {
      const row: Row<"protein_logs"> = {
        id: `example-food-${ago}-${i}`,
        user_id: userId,
        date,
        label,
        grams: Math.round(protein * proteinShare * part),
        calories: Math.round((calories * share * part) / 5) * 5,
        carbs_g: Math.round(carbs * share * part),
        fat_g: Math.round(fat * share * part),
        facts: null,
        thumb: null,
        created_at: at(date, [8, 13, 19][i], 10),
      };
      day.calories += row.calories ?? 0;
      day.protein_g += row.grams;
      day.carbs_g += row.carbs_g ?? 0;
      day.fat_g += row.fat_g ?? 0;
      day.entries += 1;
      day.with_calories += 1;
      if (date >= since) proteinLogs.push(row);
    });
    food.push(day);
  }

  // ── habits ────────────────────────────────────────────────────────────
  const habitLogs: Row<"habit_logs">[] = [];
  habits.forEach((habit, index) => {
    if (!habit.active) return;
    for (let ago = DAYS - 1; ago >= 0; ago--) {
      const date = addDays(today, -ago);
      if (!habit.weekdays.includes(weekdayOf(date))) continue;
      const roll = chance(ago * 31 + index * 7);
      // Today, the ones early in the list are done and the rest are still to come.
      const done = ago === 0 ? index % 2 === 0 : roll < (MISSED.has(ago) ? 0.25 : 0.9);
      const { target } = habit;
      const each = habit.step ?? 1;
      // A counted habit that isn't done is still part of the way there.
      const part = target === null || done ? null : Math.round((target * 0.6) / each) * each;
      if (!done && !part) continue;
      habitLogs.push({
        id: `example-tick-${ago}-${habit.id}`,
        user_id: userId,
        habit_id: habit.id,
        date,
        amount: target === null ? null : done ? target : part,
        created_at: at(date, 9 + (index % 10)),
      });
    }
  });

  // ── days and weight ───────────────────────────────────────────────────
  const days: DayStatus[] = [];
  for (let ago = DAYS - 1; ago >= 1; ago--) {
    days.push({
      user_id: userId,
      date: addDays(today, -ago),
      ate_well: null,
      complete: !MISSED.has(ago),
      freeze_used: ago === FROZEN,
    });
  }

  const latest = real.bodyWeights[real.bodyWeights.length - 1];
  const now = latest ? Number(latest.weight_kg) : 78;
  const goal = profile.goal_weight_kg === null ? null : Number(profile.goal_weight_kg);
  // A week's change towards the goal: losing half a kilo, or gaining a quarter.
  const weekly = goal === null || goal === now ? 0 : goal < now ? -0.5 : 0.25;
  const bodyWeights: Row<"body_weights">[] = [];
  for (let ago = DAYS - 1; ago >= 0; ago -= 2) {
    const date = addDays(today, -ago);
    const wobble = ago === 0 ? 0 : (chance(ago + 500) - 0.5) * 0.6;
    bodyWeights.push({
      id: `example-weight-${ago}`,
      user_id: userId,
      date,
      weight_kg: Math.round((now - (weekly * ago) / 7 + wobble) * 10) / 10,
      created_at: at(date, 7, 30),
    });
  }

  return {
    data: {
      ...real,
      profile: { ...profile, first_day: first },
      workouts,
      moves: [],
      habits,
      proteinLogs,
      habitLogs,
      sessions: recentSessions,
      days,
      bodyWeights,
    },
    sessions,
    food,
  };
}
