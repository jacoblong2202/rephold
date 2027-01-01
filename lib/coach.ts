import type { DayInfo, DayStatus } from "./day";
import { addDays, formatDayMonth, WEEKDAY_LONG, WEEKDAY_SHORT, weekdayOf } from "./dates";
import type { Exercise } from "./exercises";
import { tickedByHabit } from "./habits";
import { habitOverview, periodOf, type FoodDay } from "./overview";
import { liftTrends, recordEvents, type ProgressSession } from "./progress";
import type { VolumeOf } from "./session";
import type { AppData } from "./store";
import { fromKg, type Unit } from "./units";
import { bodyWeightIn } from "./weight";

/** The most the server will read of each part of a question. */
export const COACH_LIMITS = { context: 9000, message: 1000, turns: 16 } as const;

export type CoachTargets = { calories: number; protein: number; carbs: number; fat: number; reason: string };

export type CoachAnswer = {
  reply: string;
  /** The exercise whose line belongs with the answer. */
  chart: string | null;
  /** New daily food targets the coach suggests. Nothing changes until the person accepts. */
  targets: CoachTargets | null;
  followUps: string[];
};

export type CoachFailure =
  | "signed_out"
  | "not_configured"
  | "too_fast"
  | "daily_limit"
  | "monthly_limit"
  | "busy"
  | "declined"
  | "offline"
  | "slow"
  | "failed";

export type CoachMessage = {
  id: string;
  role: "user" | "coach";
  text: string;
  chart?: string | null;
  targets?: CoachTargets | null;
  /** What the person did with the suggested targets. */
  decided?: "set" | "ignored";
  followUps?: string[];
};

export const COACH_MESSAGE: Record<CoachFailure, string> = {
  signed_out: "You've been signed out. Sign in again and ask once more.",
  not_configured: "The coach isn't switched on yet: the app needs a Claude API key on the server.",
  too_fast: "That's a lot of questions at once. Give it a few minutes.",
  daily_limit: "That's today's questions used. They come back over the next 24 hours.",
  monthly_limit: "That's this month's questions used. They come back as the oldest pass 30 days.",
  busy: "The coach is busy. Give it a moment and ask again.",
  declined: "The coach couldn't answer that one. Try asking it another way.",
  offline: "No connection. Check it and ask again.",
  slow: "That took too long and was stopped. Ask again.",
  failed: "That didn't come back. Ask again.",
};

/** Puts the conversation to the coach, with the summary of what the person has logged. */
export async function askCoach(
  messages: Pick<CoachMessage, "role" | "text">[],
  context: string,
): Promise<{ ok: true; answer: CoachAnswer } | { ok: false; code: CoachFailure }> {
  let response: Response;
  try {
    response = await fetch("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: messages.map(({ role, text }) => ({ role, text })), context }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (error) {
    const slow = error instanceof DOMException && error.name === "TimeoutError";
    return { ok: false, code: slow ? "slow" : "offline" };
  }
  if (response.redirected || !response.headers.get("content-type")?.includes("application/json")) {
    return { ok: false, code: response.redirected ? "signed_out" : "failed" };
  }
  const body = (await response.json().catch(() => null)) as { answer?: CoachAnswer; error?: CoachFailure } | null;
  return response.ok && body?.answer ? { ok: true, answer: body.answer } : { ok: false, code: body?.error ?? "failed" };
}

// ── asked once, and kept on the phone ───────────────────────────────────

const CONSENT_KEY = "rephold.coach.consent";
const chatKey = (userId: string) => `rephold.coach.chat.${userId}`;
const KEPT = 40;

export function coachAllowed(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === "yes";
  } catch {
    return false;
  }
}

export function allowCoach() {
  try {
    localStorage.setItem(CONSENT_KEY, "yes");
  } catch {}
}

export function readChat(userId: string): CoachMessage[] {
  try {
    const saved = JSON.parse(localStorage.getItem(chatKey(userId)) ?? "[]") as unknown;
    return Array.isArray(saved)
      ? (saved as CoachMessage[]).filter((m) => m && typeof m.text === "string" && (m.role === "user" || m.role === "coach"))
      : [];
  } catch {
    return [];
  }
}

export function saveChat(userId: string, messages: CoachMessage[]) {
  try {
    if (messages.length === 0) localStorage.removeItem(chatKey(userId));
    else localStorage.setItem(chatKey(userId), JSON.stringify(messages.slice(-KEPT)));
  } catch {}
}

/** A question asked from another screen, waiting for the coach to open. Memory only. */
let waiting: string | null = null;
export const handOffQuestion = (question: string) => {
  waiting = question;
};
export const takeQuestion = () => {
  const question = waiting;
  waiting = null;
  return question;
};

// ── what the coach is told ──────────────────────────────────────────────

const one = (n: number) => String(Math.round(n * 10) / 10);
const day = (iso: string) => formatDayMonth(iso);

/**
 * Everything the coach knows about the person, as plain text: goals, today, the last two
 * weeks of food, the plan, recent workouts, how each main lift has moved, weight and habits.
 * No name, email or photo goes in it.
 */
export function coachContext(input: {
  data: AppData;
  day: DayInfo;
  days: DayStatus[];
  streak: number;
  unit: Unit;
  today: string;
  sessions: ProgressSession[] | null;
  food: FoodDay[] | null;
  info: (name: string) => Exercise | null;
  volumeOf: VolumeOf;
}): string {
  const { data, day: now, days, streak, unit, today, sessions, food, info, volumeOf } = input;
  const { profile } = data;
  const lines: string[] = [];
  const add = (line: string) => lines.push(line);

  add(`Today is ${WEEKDAY_LONG[weekdayOf(today)]} ${today}. Weights are in ${unit}.`);
  add(
    `Daily targets: ${profile.calorie_target ? `${profile.calorie_target} kcal` : "no calorie target set"}, protein ${profile.protein_target_g} g` +
      `${profile.carbs_target_g ? `, carbs ${profile.carbs_target_g} g` : ""}${profile.fat_target_g ? `, fat ${profile.fat_target_g} g` : ""}.`,
  );

  // Body weight
  const weighIns = data.bodyWeights.map((w) => ({ date: w.date, kg: Number(w.weight_kg) }));
  if (weighIns.length > 0) {
    const recent = weighIns.slice(-8).map((w) => `${day(w.date)} ${one(bodyWeightIn(w.kg, unit))}`);
    add(`Body weight (${unit}), oldest first: ${recent.join(", ")}. ${weighIns.length} weigh-ins in all, the first ${one(bodyWeightIn(weighIns[0].kg, unit))} on ${weighIns[0].date}.`);
  } else {
    add("Body weight: no weigh-ins logged.");
  }
  if (profile.goal_weight_kg !== null) {
    add(`Goal weight: ${one(bodyWeightIn(Number(profile.goal_weight_kg), unit))} ${unit}${profile.goal_date ? ` by ${profile.goal_date}` : ""}.`);
  }

  // Today
  const planned = now.scheduled.map((w) => w.name).join(" and ");
  add(
    `Today so far: ${Math.round(now.calories)} kcal, protein ${Math.round(now.proteinTotal)} g, carbs ${Math.round(now.carbs)} g, fat ${Math.round(now.fat)} g. ` +
      `Training: ${now.restDay ? "rest day" : `${planned} planned, ${now.trained ? "done" : "not done yet"}`}. ` +
      `Habits: ${now.habitsDone} of ${now.activeHabits.length} done.`,
  );
  const last14 = days.filter((d) => d.date > addDays(today, -14) && d.date <= today);
  add(`Streak: ${streak} days. Days that counted in the last 14: ${last14.filter((d) => d.complete || d.freeze_used).length}.`);

  // Food
  if (food && food.length > 0) {
    const rows = [...food].filter((d) => d.entries > 0).sort((a, b) => a.date.localeCompare(b.date));
    const shown = rows.slice(-14).map((d) => `${WEEKDAY_SHORT[weekdayOf(d.date)]} ${day(d.date)}: ${d.with_calories > 0 ? `${Math.round(d.calories)} kcal, ` : ""}${Math.round(d.protein_g)} g protein`);
    const withCalories = rows.filter((d) => d.with_calories > 0);
    const mean = (list: number[]) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);
    add(`Food logged on ${rows.length} of the last 30 days. Average on logged days: ${mean(withCalories.map((d) => d.calories)) ?? "no"} kcal, ${mean(rows.map((d) => d.protein_g)) ?? 0} g protein.`);
    add(`Food by day, latest 14 logged days:\n${shown.join("\n")}`);
  } else if (food) {
    add("Food: nothing logged in the last 30 days.");
  }

  // Plan
  if (data.workouts.length > 0) {
    add(
      `Training plan:\n${data.workouts
        .map((w) => `${w.name} (${w.weekdays.length ? w.weekdays.map((d) => WEEKDAY_SHORT[d]).join(", ") : "no set day"}): ${w.exercises.map((e) => `${e.name} ${e.target_sets}x${e.target_reps}`).join("; ")}`)
        .join("\n")}`,
    );
  } else {
    add("Training plan: none set up.");
  }

  // Sessions and lifts
  if (sessions) {
    const done = sessions.filter((s) => s.completed_at && s.date <= today);
    const month = done.filter((s) => s.date > addDays(today, -30));
    add(`Workouts finished: ${month.length} in the last 30 days, ${done.filter((s) => s.date > addDays(today, -7)).length} in the last 7, ${done.length} in all.`);
    if (month.length > 0) {
      add(
        `Latest workouts:\n${month
          .slice(0, 8)
          .map((s) => `${day(s.date)} ${s.workout_name}: ${s.set_logs.length} sets, ${Math.round(fromKg(volumeOf(s.set_logs, s.date), unit))} ${unit} lifted`)
          .join("\n")}`,
      );
    }
    const trends = liftTrends(done, info, today, 90, 8);
    if (trends.length > 0) {
      add(
        `Lifts, best of each session over 90 days, oldest first (weighted lifts as estimated one-rep max in ${unit}, bodyweight moves as most reps in a set, holds in seconds):\n${trends
          .map((t) => `${t.name}: ${t.points.slice(-8).map((p) => `${day(p.date)} ${t.kind === "weight" ? one(fromKg(p.value, unit)) : Math.round(p.value)}`).join(", ")}`)
          .join("\n")}`,
      );
    }
    const records = recordEvents(done, info).filter((r) => r.date > addDays(today, -30));
    if (records.length > 0) {
      add(`Personal bests in the last 30 days: ${records.slice(0, 8).map((r) => `${r.name} ${r.kind === "weight" ? `${one(fromKg(r.weightKg, unit))} ${unit} x ${r.reps}` : `${r.reps} ${r.timed ? "s" : "reps"}`} (${day(r.date)})`).join("; ")}.`);
    }
  }

  // Habits
  if (data.habits.length > 0) {
    const overview = habitOverview(data.habits, tickedByHabit(data.habits, data.habitLogs), periodOf("month", today), today);
    const rows = overview.rows.filter((r) => r.habit.active).map((r) => `${r.habit.name} ${r.done}/${r.due}`);
    if (rows.length > 0) add(`Habits, days done out of days due in the last 30: ${rows.join("; ")}.`);
  }

  return lines.join("\n").slice(0, COACH_LIMITS.context);
}
