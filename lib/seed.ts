import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Insert } from "./database.types";
import { addDays, fromISO, weekdayOf } from "./dates";
import { uuid } from "./uuid";

/**
 * Development sample data. Runs as the signed-in user through RLS, so it can
 * only ever touch that user's rows. Replaces whatever the account already has.
 */

type Client = SupabaseClient<Database>;

const WORKOUTS = [
  {
    name: "Push",
    weekdays: [1, 4],
    exercises: [
      { name: "Bench press", sets: 4, reps: 8, start: 72.5, step: 2.5 },
      { name: "Overhead press", sets: 3, reps: 8, start: 42.5, step: 1.25 },
      { name: "Incline dumbbell press", sets: 3, reps: 10, start: 26, step: 1 },
      { name: "Lateral raise", sets: 3, reps: 15, start: 9, step: 0.5 },
      { name: "Triceps pushdown", sets: 3, reps: 12, start: 27.5, step: 1.25 },
    ],
  },
  {
    name: "Pull",
    weekdays: [2, 5],
    exercises: [
      { name: "Deadlift", sets: 3, reps: 5, start: 120, step: 5 },
      { name: "Pull-up", sets: 4, reps: 8, start: 0, step: 2.5 },
      { name: "Barbell row", sets: 3, reps: 8, start: 65, step: 2.5 },
      { name: "Face pull", sets: 3, reps: 15, start: 20, step: 1.25 },
      { name: "Biceps curl", sets: 3, reps: 12, start: 14, step: 0.5 },
    ],
  },
  {
    name: "Legs",
    weekdays: [3, 6],
    exercises: [
      { name: "Back squat", sets: 4, reps: 6, start: 95, step: 2.5 },
      { name: "Romanian deadlift", sets: 3, reps: 8, start: 80, step: 2.5 },
      { name: "Leg press", sets: 3, reps: 12, start: 160, step: 5 },
      { name: "Leg curl", sets: 3, reps: 12, start: 40, step: 2.5 },
      { name: "Calf raise", sets: 4, reps: 15, start: 60, step: 2.5 },
    ],
  },
];

const HABITS: Array<Pick<Insert<"habits">, "name" | "kind" | "time_of_day">> = [
  { name: "Creatine 5 g", kind: "supplement", time_of_day: "morning" },
  { name: "Vitamin D", kind: "supplement", time_of_day: "morning" },
  { name: "Omega-3", kind: "supplement", time_of_day: "morning" },
  { name: "Magnesium", kind: "supplement", time_of_day: "evening" },
  { name: "10,000 steps", kind: "habit", time_of_day: "anytime" },
  { name: "Stretch 10 min", kind: "habit", time_of_day: "evening" },
  { name: "In bed by 11", kind: "habit", time_of_day: "evening" },
];

const MEALS = [
  { name: "Whey shake", grams: 30 },
  { name: "Chicken and rice", grams: 45 },
  { name: "Greek yoghurt bowl", grams: 25 },
  { name: "Three-egg omelette", grams: 20 },
  { name: "Salmon and potatoes", grams: 38 },
];

const TARGET = 150;
const HISTORY_DAYS = 35;
/** Days ago that were left incomplete. Day 6 is covered by a freeze. */
const MISSED = new Set([6, 15, 16, 23, 30]);
const FROZEN = 6;


function chunks<T>(rows: T[], size = 400): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

async function check(op: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await op;
  if (error) throw new Error(error.message);
}

export async function seedSampleData(supabase: Client, userId: string, today: string) {
  // Clear the account's existing data. Sessions first: deleting workouts only detaches them.
  await check(supabase.from("workout_sessions").delete().eq("user_id", userId));
  await check(supabase.from("workouts").delete().eq("user_id", userId));
  await check(supabase.from("habits").delete().eq("user_id", userId));
  await check(supabase.from("protein_logs").delete().eq("user_id", userId));
  await check(supabase.from("saved_meals").delete().eq("user_id", userId));
  await check(supabase.from("day_status").delete().eq("user_id", userId));

  const workouts = WORKOUTS.map((w) => ({ ...w, id: uuid() }));
  await check(
    supabase.from("workouts").insert(
      workouts.map((w, i) => ({
        id: w.id,
        user_id: userId,
        name: w.name,
        weekdays: w.weekdays,
        created_at: new Date(Date.now() - (3 - i) * 1000).toISOString(),
      })),
    ),
  );
  await check(
    supabase.from("workout_exercises").insert(
      workouts.flatMap((w) =>
        w.exercises.map((e, position) => ({
          workout_id: w.id,
          user_id: userId,
          name: e.name,
          target_sets: e.sets,
          target_reps: e.reps,
          position,
        })),
      ),
    ),
  );

  const habits = HABITS.map((h, position) => ({ ...h, id: uuid(), user_id: userId, position }));
  await check(supabase.from("habits").insert(habits));
  await check(supabase.from("saved_meals").insert(MEALS.map((m) => ({ ...m, user_id: userId }))));

  const sessions: Insert<"workout_sessions">[] = [];
  const sets: Insert<"set_logs">[] = [];
  const protein: Insert<"protein_logs">[] = [];
  const habitLogs: Insert<"habit_logs">[] = [];
  const days: Insert<"day_status">[] = [];
  const timesDone = new Map<string, number>();

  const at = (date: string, hour: number, minute = 0) => {
    const d = fromISO(date);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };

  for (let ago = HISTORY_DAYS; ago >= 1; ago--) {
    const date = addDays(today, -ago);
    const missed = MISSED.has(ago);
    const workout = workouts.find((w) => w.weekdays.includes(weekdayOf(date)));

    // Training: missed days skip the session; otherwise log every set with steady progression.
    if (workout && !(missed && ago % 2 === 0)) {
      const sessionId = uuid();
      const n = timesDone.get(workout.id) ?? 0;
      timesDone.set(workout.id, n + 1);
      sessions.push({
        id: sessionId,
        user_id: userId,
        workout_id: workout.id,
        workout_name: workout.name,
        date,
        started_at: at(date, 18, 5),
        completed_at: at(date, 19, 2),
      });
      workout.exercises.forEach((e, ei) => {
        const weight = e.start + Math.floor(n / 2) * e.step;
        for (let s = 1; s <= e.sets; s++) {
          // The last set sometimes comes up a rep or two short. That's training.
          const drop = s === e.sets && (n + ei) % 3 === 0 ? 1 + ((n + ei) % 2) : 0;
          sets.push({
            session_id: sessionId,
            user_id: userId,
            exercise_name: e.name,
            set_number: s,
            reps: e.reps - drop,
            weight_kg: weight,
            created_at: at(date, 18, 8 + ei * 10 + s * 2),
          });
        }
      });
    }

    // Protein: four entries on a good day, two on a missed one.
    const meals = missed
      ? [
          { label: "Whey shake", grams: 30, hour: 8 },
          { label: "Chicken and rice", grams: 45, hour: 13 },
        ]
      : [
          { label: ago % 2 ? "Three-egg omelette" : "Greek yoghurt bowl", grams: ago % 2 ? 20 : 25, hour: 8 },
          { label: "Chicken and rice", grams: 45, hour: 13 },
          { label: "Whey shake", grams: 30, hour: 16 },
          { label: ago % 3 ? "Salmon and potatoes" : null, grams: ago % 3 ? 38 : 40, hour: 19 },
          { label: null, grams: 20, hour: 21 },
        ];
    meals.forEach((m) =>
      protein.push({ user_id: userId, date, grams: m.grams, label: m.label, created_at: at(date, m.hour, 10) }),
    );

    // Habits: everything on a good day; a missed day drops the evening ones.
    habits.forEach((h) => {
      if (missed && h.time_of_day === "evening") return;
      habitLogs.push({ habit_id: h.id, user_id: userId, date, created_at: at(date, 9) });
    });

    days.push({
      user_id: userId,
      date,
      complete: !missed,
      freeze_used: ago === FROZEN,
      ate_well: missed ? false : ago % 9 !== 0,
    });
  }

  // Today: partway through, so the Today screen has something to do.
  protein.push(
    { user_id: userId, date: today, grams: 20, label: "Three-egg omelette", created_at: at(today, 8, 10) },
    { user_id: userId, date: today, grams: 45, label: "Chicken and rice", created_at: at(today, 13, 5) },
  );
  habits
    .filter((h) => h.kind === "supplement" && h.time_of_day === "morning")
    .forEach((h) => habitLogs.push({ habit_id: h.id, user_id: userId, date: today, created_at: at(today, 8) }));
  days.push({ user_id: userId, date: today, complete: false, freeze_used: false, ate_well: null });

  for (const part of chunks(sessions)) await check(supabase.from("workout_sessions").insert(part));
  for (const part of chunks(sets)) await check(supabase.from("set_logs").insert(part));
  for (const part of chunks(protein)) await check(supabase.from("protein_logs").insert(part));
  for (const part of chunks(habitLogs)) await check(supabase.from("habit_logs").insert(part));
  for (const part of chunks(days)) await check(supabase.from("day_status").insert(part));

  await check(
    supabase
      .from("profiles")
      .update({ protein_target_g: TARGET, onboarding_complete: true })
      .eq("id", userId),
  );
}
