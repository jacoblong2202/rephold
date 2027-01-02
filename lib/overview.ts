import { addDays, fromISO, toISO, WEEKDAY_LETTER, WEEKDAY_LONG, weekStart, weekdayOf } from "./dates";
import type { ProgressSession, RecordEvent } from "./progress";
import type { VolumeOf } from "./session";
import type { WeighIn } from "./weight";

/**
 * The numbers behind the Progress page. Every range ends today and looks back, so a
 * Monday or the first of a month is never an empty page.
 */
export type Span = "week" | "month" | "quarter" | "year";

/** One bar: a day of a week or month, a week of three months, or a month of a year. */
export type Bucket = { from: string; to: string; label: string; name: string };

export type Period = {
  span: Span;
  from: string;
  /** Always today. */
  to: string;
  days: number;
  /** How the range reads in a sentence: "in the last 7 days". */
  phrase: string;
  /** What one bar stands for. */
  each: "day" | "week" | "month";
  buckets: Bucket[];
};

const monthLong = new Intl.DateTimeFormat("en-GB", { month: "long" });
const monthShort = new Intl.DateTimeFormat("en-GB", { month: "short" });
const dayOf = (iso: string) => fromISO(iso).getDate();
const earlier = (a: string, b: string) => (a < b ? a : b);
const dated = (iso: string) => `${dayOf(iso)} ${monthShort.format(fromISO(iso))}`;

function eachDay(from: string, to: string, visit: (date: string) => void) {
  for (let date = from; date <= to; date = addDays(date, 1)) visit(date);
}

const countDays = (from: string, to: string) =>
  Math.round((fromISO(to).getTime() - fromISO(from).getTime()) / 86_400_000) + 1;

export function periodOf(span: Span, today: string): Period {
  const build = (from: string, phrase: string, each: Period["each"], buckets: Bucket[]): Period => ({
    span,
    from,
    to: today,
    days: countDays(from, today),
    phrase,
    each,
    buckets,
  });

  if (span === "week" || span === "month") {
    const from = addDays(today, span === "week" ? -6 : -29);
    const buckets: Bucket[] = [];
    eachDay(from, today, (date) =>
      buckets.push({
        from: date,
        to: date,
        label: span === "week" ? WEEKDAY_LETTER[weekdayOf(date)] : String(dayOf(date)),
        name: date === today ? "Today" : `${WEEKDAY_LONG[weekdayOf(date)]} ${dated(date)}`,
      }),
    );
    return build(from, span === "week" ? "in the last 7 days" : "in the last 30 days", "day", buckets);
  }

  if (span === "quarter") {
    // Thirteen Monday-to-Sunday weeks, the last of them this one.
    const from = addDays(weekStart(today), -12 * 7);
    let month = "";
    const buckets = Array.from({ length: 13 }, (_, i): Bucket => {
      const start = addDays(from, i * 7);
      const name = monthShort.format(fromISO(start));
      const label = name === month ? "" : name;
      month = name;
      return {
        from: start,
        to: earlier(addDays(start, 6), today),
        label,
        name: i === 12 ? "This week" : `Week of ${dated(start)}`,
      };
    });
    return build(from, "in the last 3 months", "week", buckets);
  }

  const at = fromISO(today);
  const buckets = Array.from({ length: 12 }, (_, i): Bucket => {
    const first = new Date(at.getFullYear(), at.getMonth() - 11 + i, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    return {
      from: toISO(first),
      to: earlier(toISO(last), today),
      label: monthShort.format(first).slice(0, 1),
      name: `${monthLong.format(first)} ${first.getFullYear()}`,
    };
  });
  return build(buckets[0].from, "in the last 12 months", "month", buckets);
}

// ── training ────────────────────────────────────────────────────────────

export type TrainingTally = { workouts: number; sets: number; volumeKg: number };
export type TrainingOverview = TrainingTally & {
  records: number;
  perBucket: TrainingTally[];
  /** Workouts finished in the range, newest first. */
  sessions: ProgressSession[];
};

export function trainingOverview(
  sessions: ProgressSession[],
  records: RecordEvent[],
  volumeOf: VolumeOf,
  period: Period,
): TrainingOverview {
  const done = sessions.filter((s) => s.completed_at && s.date >= period.from && s.date <= period.to);
  const tally = (list: ProgressSession[]): TrainingTally => {
    return {
      workouts: list.length,
      sets: list.reduce((n, s) => n + s.set_logs.length, 0),
      // Each workout is counted at what the lifter weighed that day.
      volumeKg: list.reduce((sum, s) => sum + volumeOf(s.set_logs, s.date), 0),
    };
  };
  return {
    ...tally(done),
    records: records.filter((r) => r.date >= period.from && r.date <= period.to).length,
    perBucket: period.buckets.map((b) => tally(done.filter((s) => s.date >= b.from && s.date <= b.to))),
    sessions: [...done].sort((a, b) => b.date.localeCompare(a.date)),
  };
}

// ── food ────────────────────────────────────────────────────────────────

/** One day of food, as the `food_by_day` database function returns it. */
export type FoodDay = {
  date: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  entries: number;
  with_calories: number;
};

/** One measure of food: its daily average, the days it landed on target, and a bar for each bucket. */
export type FoodMeasure = {
  /** Over the days that have it. Null when none does. */
  average: number | null;
  days: number;
  hit: number;
  /** The daily average inside each bucket, 0 when nothing was logged. */
  perBucket: number[];
};

export type DietOverview = {
  loggedDays: number;
  calories: FoodMeasure;
  protein: FoodMeasure;
  carbs: number | null;
  fat: number | null;
  /** The days with something logged, newest first. */
  days: FoodDay[];
};

/** Calories count as on target within a tenth of the goal, either side. */
export const CALORIES_WITHIN = 0.1;
export const caloriesOnTarget = (calories: number, goal: number | null) =>
  goal !== null && goal > 0 && Math.abs(calories - goal) <= goal * CALORIES_WITHIN;

const mean = (values: number[]) =>
  values.length === 0 ? null : Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);

export function dietOverview(
  rows: FoodDay[],
  period: Period,
  goals: { calories: number | null; protein: number },
): DietOverview {
  const days = rows.filter((r) => r.date >= period.from && r.date <= period.to && r.entries > 0);
  const withCalories = days.filter((d) => d.with_calories > 0);
  const measure = (list: FoodDay[], pick: (d: FoodDay) => number, hit: (n: number) => boolean): FoodMeasure => ({
    average: mean(list.map(pick)),
    days: list.length,
    hit: list.filter((d) => hit(pick(d))).length,
    perBucket: period.buckets.map((b) => mean(list.filter((d) => d.date >= b.from && d.date <= b.to).map(pick)) ?? 0),
  });
  return {
    loggedDays: days.length,
    calories: measure(
      withCalories,
      (d) => d.calories,
      (n) => caloriesOnTarget(n, goals.calories),
    ),
    protein: measure(
      days,
      (d) => d.protein_g,
      (n) => n >= goals.protein,
    ),
    carbs: mean(withCalories.map((d) => d.carbs_g)),
    fat: mean(withCalories.map((d) => d.fat_g)),
    days: [...days].sort((x, y) => y.date.localeCompare(x.date)),
  };
}

// ── body weight ─────────────────────────────────────────────────────────

export type WeightOverview = {
  /** The weigh-ins inside the range, oldest first. */
  inside: WeighIn[];
  /** The last one before it, so the line can come in from the edge. */
  before: WeighIn | null;
  /** Kilograms gained (positive) or lost across the range. Null with nothing to compare. */
  changeKg: number | null;
};

export function weightOverview(weighIns: WeighIn[], period: Period): WeightOverview {
  const inside = weighIns.filter((w) => w.date >= period.from && w.date <= period.to);
  const before = weighIns.filter((w) => w.date < period.from).at(-1) ?? null;
  const latest = inside.at(-1);
  // Measured from where the range began: the weigh-in before it, else its first.
  const base = before ?? inside[0];
  return {
    inside,
    before,
    changeKg: latest && base.id !== latest.id ? Number(latest.weight_kg) - Number(base.weight_kg) : null,
  };
}
