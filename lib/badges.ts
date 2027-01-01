import { addDays } from "./dates";

export type BadgeKind = "streak" | "workout" | "best" | "meal";

export type Badge = {
  id: string;
  kind: BadgeKind;
  name: string;
  /** What earns it, in a few words. */
  need: string;
  at: number;
  earned: boolean;
};

/** What the badges are counted from. `streak` is the longest run there has been, not only the current one. */
export type Tally = { streak: number; workouts: number; bests: number; meals: number };

const LIST: Omit<Badge, "earned">[] = [
  { id: "streak-7", kind: "streak", name: "First week", need: "7 day streak", at: 7 },
  { id: "streak-14", kind: "streak", name: "Fortnight", need: "14 day streak", at: 14 },
  { id: "streak-30", kind: "streak", name: "Month in", need: "30 day streak", at: 30 },
  { id: "streak-100", kind: "streak", name: "Hundred up", need: "100 day streak", at: 100 },
  { id: "streak-365", kind: "streak", name: "Full year", need: "365 day streak", at: 365 },
  { id: "workout-1", kind: "workout", name: "First rep", need: "1 workout", at: 1 },
  { id: "workout-25", kind: "workout", name: "Regular", need: "25 workouts", at: 25 },
  { id: "workout-100", kind: "workout", name: "Centurion", need: "100 workouts", at: 100 },
  { id: "best-1", kind: "best", name: "New best", need: "1 personal best", at: 1 },
  { id: "meal-5", kind: "meal", name: "Plate one", need: "5 meals logged", at: 5 },
  { id: "meal-50", kind: "meal", name: "Well fed", need: "50 meals logged", at: 50 },
  { id: "meal-500", kind: "meal", name: "Every bite", need: "500 meals logged", at: 500 },
];

const COUNT: Record<BadgeKind, keyof Tally> = { streak: "streak", workout: "workouts", best: "bests", meal: "meals" };

/** Every badge, in the order they are shown, with whether the tally has reached it. */
export function badgesFor(tally: Tally): Badge[] {
  return LIST.map((b) => ({ ...b, earned: tally[COUNT[b.kind]] >= b.at }));
}

/** The next streak badge still to earn, or null once all are. */
export function nextStreakBadge(streak: number): number | null {
  return LIST.find((b) => b.kind === "streak" && b.at > streak)?.at ?? null;
}

/**
 * The longest unbroken run of days that counted. A frozen day holds a run together
 * without adding to it, the same rule as the current streak.
 */
export function longestStreak(days: { date: string; complete: boolean; freeze_used: boolean }[]): number {
  const held = days.filter((d) => d.complete || d.freeze_used).sort((a, b) => a.date.localeCompare(b.date));
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const d of held) {
    if (previous === null || addDays(previous, 1) !== d.date) run = 0;
    if (d.complete) run += 1;
    best = Math.max(best, run);
    previous = d.date;
  }
  return best;
}
