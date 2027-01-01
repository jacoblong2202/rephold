import { addDays } from "./dates";

export type BadgeKind =
  | "streak"
  | "workout"
  | "best"
  | "lifted"
  | "exercise"
  | "meal"
  | "scan"
  | "calories"
  | "protein"
  | "weighIn"
  | "goal"
  | "group"
  | "coach"
  | "early";

export type Badge = {
  /** Also the name of its picture in /badges. */
  id: string;
  kind: BadgeKind;
  name: string;
  /** What earns it, in a few words. */
  need: string;
  at: number;
  earned: boolean;
};

/**
 * What the badges are counted from, over the whole history. `streak` is the longest run there
 * has been, not only the current one. The yes-or-no ones count 1 once they have happened.
 */
export type Tally = {
  streak: number;
  workouts: number;
  bests: number;
  /** Everything lifted, in tonnes. */
  tonnes: number;
  /** Different exercises done at least once. */
  exercises: number;
  meals: number;
  /** Meals logged from a photo. */
  scans: number;
  /** Days that ended on the calorie target, and days at or over the protein target. */
  calorieDays: number;
  proteinDays: number;
  weighIns: number;
  goalReached: number;
  groups: number;
  coachAsks: number;
  /** Workouts finished early in the morning. */
  earlyWorkouts: number;
};

export const NO_TALLY: Tally = {
  streak: 0,
  workouts: 0,
  bests: 0,
  tonnes: 0,
  exercises: 0,
  meals: 0,
  scans: 0,
  calorieDays: 0,
  proteinDays: 0,
  weighIns: 0,
  goalReached: 0,
  groups: 0,
  coachAsks: 0,
  earlyWorkouts: 0,
};

const LIST: Omit<Badge, "earned">[] = [
  { id: "streak-3", kind: "streak", name: "Three in a row", need: "3 day streak", at: 3 },
  { id: "streak-7", kind: "streak", name: "First week", need: "7 day streak", at: 7 },
  { id: "streak-14", kind: "streak", name: "Fortnight", need: "14 day streak", at: 14 },
  { id: "streak-30", kind: "streak", name: "Month in", need: "30 day streak", at: 30 },
  { id: "streak-100", kind: "streak", name: "Hundred up", need: "100 day streak", at: 100 },
  { id: "streak-365", kind: "streak", name: "Full year", need: "365 day streak", at: 365 },
  { id: "workout-1", kind: "workout", name: "First rep", need: "1 workout", at: 1 },
  { id: "workout-10", kind: "workout", name: "Settling in", need: "10 workouts", at: 10 },
  { id: "workout-25", kind: "workout", name: "Regular", need: "25 workouts", at: 25 },
  { id: "workout-50", kind: "workout", name: "Fifty strong", need: "50 workouts", at: 50 },
  { id: "workout-100", kind: "workout", name: "Centurion", need: "100 workouts", at: 100 },
  { id: "workout-250", kind: "workout", name: "Lifer", need: "250 workouts", at: 250 },
  { id: "best-1", kind: "best", name: "New best", need: "1 personal best", at: 1 },
  { id: "best-10", kind: "best", name: "On the rise", need: "10 personal bests", at: 10 },
  { id: "best-50", kind: "best", name: "Record breaker", need: "50 personal bests", at: 50 },
  { id: "lifted-10t", kind: "lifted", name: "Ten tonnes", need: "10,000 kg lifted", at: 10 },
  { id: "lifted-100t", kind: "lifted", name: "Heavy hauler", need: "100,000 kg lifted", at: 100 },
  { id: "lifted-1000t", kind: "lifted", name: "Mountain mover", need: "1,000,000 kg lifted", at: 1000 },
  { id: "exercises-25", kind: "exercise", name: "Explorer", need: "25 different exercises", at: 25 },
  { id: "meal-5", kind: "meal", name: "Plate one", need: "5 meals logged", at: 5 },
  { id: "meal-50", kind: "meal", name: "Well fed", need: "50 meals logged", at: 50 },
  { id: "meal-500", kind: "meal", name: "Every bite", need: "500 meals logged", at: 500 },
  { id: "scan-1", kind: "scan", name: "Snapshot", need: "1 meal from a photo", at: 1 },
  { id: "calories-7", kind: "calories", name: "On target", need: "7 days on your calories", at: 7 },
  { id: "calories-30", kind: "calories", name: "Dialled in", need: "30 days on your calories", at: 30 },
  { id: "protein-7", kind: "protein", name: "Protein week", need: "7 days hitting protein", at: 7 },
  { id: "protein-30", kind: "protein", name: "Protein month", need: "30 days hitting protein", at: 30 },
  { id: "weight-1", kind: "weighIn", name: "On the scale", need: "1 weigh-in", at: 1 },
  { id: "weight-10", kind: "weighIn", name: "Keeping track", need: "10 weigh-ins", at: 10 },
  { id: "weight-goal", kind: "goal", name: "Goal reached", need: "Reach your goal weight", at: 1 },
  { id: "group-join", kind: "group", name: "Team player", need: "Join a group", at: 1 },
  { id: "coach-1", kind: "coach", name: "Good question", need: "Ask the coach", at: 1 },
  { id: "early-bird", kind: "early", name: "Early bird", need: "A workout done by 8am", at: 1 },
];

const COUNT: Record<BadgeKind, keyof Tally> = {
  streak: "streak",
  workout: "workouts",
  best: "bests",
  lifted: "tonnes",
  exercise: "exercises",
  meal: "meals",
  scan: "scans",
  calories: "calorieDays",
  protein: "proteinDays",
  weighIn: "weighIns",
  goal: "goalReached",
  group: "groups",
  coach: "coachAsks",
  early: "earlyWorkouts",
};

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

/** Workouts finished between 4 and 8 in the morning, by the clock where they were done. */
export function earlyWorkouts(finished: (string | null)[]): number {
  return finished.filter((at) => {
    if (!at) return false;
    const hour = new Date(at).getHours();
    return hour >= 4 && hour < 8;
  }).length;
}
