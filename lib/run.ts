import type { Row } from "./database.types";
import { addDays, weekdayOf, weekStart } from "./dates";

/**
 * Running, as numbers. Distances are stored in metres and times in seconds; a pace is
 * seconds for a kilometre. Everything here is plain arithmetic, so it can be tested.
 */

/** A run as the app holds it. The line it followed is only loaded when a run is opened. */
export type Run = Omit<Row<"runs">, "route"> & { route?: Point[] | null };
export type RunPlan = Row<"run_plans">;
/** Latitude and longitude, in degrees. */
export type Point = [number, number];

export const RUN_KINDS = ["easy", "long", "tempo", "intervals"] as const;
export type RunKind = (typeof RUN_KINDS)[number];
export const KIND_LABEL: Record<RunKind, string> = { easy: "Easy", long: "Long run", tempo: "Tempo", intervals: "Intervals" };
export const EFFORTS = ["Easy", "Steady", "Hard", "All out"] as const;

/** Every column of a run but its route, for the list that is loaded with the app. */
export const RUN_COLUMNS =
  "id, user_id, date, started_at, completed_at, name, goal_km, goal_seconds, distance_m, duration_s, paused_s, climb_m, splits, source, treadmill, effort, note, plan_id, created_at";

/** A run shorter than this is a false start, and is not kept. */
export const MIN_RUN_M = 100;

const asKind = (kind: string): RunKind => (RUN_KINDS.includes(kind as RunKind) ? (kind as RunKind) : "easy");

/** "5", "7.5": a distance in a name, with no trailing zero. */
export const kmWords = (km: number) => String(Math.round(Number(km) * 10) / 10);

/** "Easy 5 km", "Long run 10 km". */
export const planName = (plan: Pick<RunPlan, "kind" | "distance_km">) =>
  `${KIND_LABEL[asKind(plan.kind)]} ${kmWords(plan.distance_km)} km`;

/** Metres between two points on the ground. */
export function metresBetween(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "3.42": kilometres to two places, as a watch shows them. */
export const formatKm = (metres: number, places = 2) => (metres / 1000).toFixed(places);

/** "5:37" for a kilometre. A dash when there is nothing to divide. */
export function formatPace(secondsPerKm: number | null): string {
  if (secondsPerKm === null || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0 || secondsPerKm > 3600) return "–";
  const whole = Math.round(secondsPerKm);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Seconds for a kilometre over a whole run. */
export const paceOf = (distanceM: number, seconds: number) => (distanceM >= 50 && seconds > 0 ? seconds / (distanceM / 1000) : null);

/** "28:14", or "1:02:09" past the hour. */
export function formatRunTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
}

/** "4 h 36 min", "52 min": a total, said in words. */
export function formatHours(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  return h > 0 ? `${h} h ${minutes % 60} min` : `${minutes} min`;
}

/** The seconds each whole kilometre took, read from what is stored. */
export function splitsOf(run: Pick<Run, "splits">): number[] {
  return Array.isArray(run.splits) ? run.splits.filter((s): s is number => typeof s === "number" && s > 0) : [];
}

/** The line a run followed, read from what is stored. Anything malformed is dropped. */
export function routeOf(value: unknown): Point[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (p): p is Point => Array.isArray(p) && p.length === 2 && typeof p[0] === "number" && typeof p[1] === "number",
  );
}

/** Thins a line to at most `max` points, keeping both ends, and rounds to about a metre. */
export function thinRoute(points: Point[], max = 600): Point[] {
  const step = Math.max(1, Math.ceil(points.length / max));
  const kept = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  return kept.map(([lat, lng]) => [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5]);
}

/**
 * The line as an SVG path inside a box, north up and true to shape. Null with fewer than
 * two points. `end` is where the line stops, for the dot.
 */
export function routePath(points: Point[], width: number, height: number, pad = 18) {
  if (points.length < 2) return null;
  const midLat = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  // A degree of longitude is shorter than one of latitude away from the equator.
  const squeeze = Math.cos((midLat * Math.PI) / 180);
  const xs = points.map((p) => p[1] * squeeze);
  const ys = points.map((p) => -p[0]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(Math.max(...xs) - minX, 1e-6);
  const spanY = Math.max(Math.max(...ys) - minY, 1e-6);
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;
  const at = (i: number) => [offX + (xs[i] - minX) * scale, offY + (ys[i] - minY) * scale] as const;
  const d = points.map((_, i) => `${i === 0 ? "M" : "L"}${at(i)[0].toFixed(1)} ${at(i)[1].toFixed(1)}`).join("");
  return { d, start: at(0), end: at(points.length - 1) };
}

/** A rough count of what a run burned: about one kilocalorie for each kilogram over each kilometre. */
export const caloriesBurned = (distanceM: number, bodyKg: number | null) =>
  bodyKg && bodyKg > 0 ? Math.round((distanceM / 1000) * bodyKg) : null;

// ── the week ────────────────────────────────────────────────────────────

/** The runs planned for a day. */
export const plannedRunsFor = (plans: RunPlan[], date: string) => {
  const dow = weekdayOf(date);
  return plans.filter((p) => p.weekdays.includes(dow));
};

export type WeekRuns = {
  /** Metres run, Monday to Sunday. */
  perDay: number[];
  distanceM: number;
  seconds: number;
  done: number;
  planned: number;
  /** Kilometres the week's plan adds up to. */
  plannedKm: number;
};

export function weekRuns(runs: Pick<Run, "date" | "distance_m" | "duration_s">[], plans: RunPlan[], today: string): WeekRuns {
  const start = weekStart(today);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const inWeek = runs.filter((r) => r.date >= start && r.date <= dates[6]);
  const planned = dates.flatMap((date) => plannedRunsFor(plans, date));
  return {
    perDay: dates.map((date) => inWeek.filter((r) => r.date === date).reduce((sum, r) => sum + r.distance_m, 0)),
    distanceM: inWeek.reduce((sum, r) => sum + r.distance_m, 0),
    seconds: inWeek.reduce((sum, r) => sum + r.duration_s, 0),
    done: inWeek.length,
    planned: planned.length,
    plannedKm: planned.reduce((sum, p) => sum + Number(p.distance_km), 0),
  };
}

// ── bests ───────────────────────────────────────────────────────────────

export const BEST_DISTANCES = [1, 5, 10] as const;

/**
 * The quickest a run covered `km` kilometres, in seconds. From its kilometre times when it
 * has them: the fastest stretch of that many in a row. A run without them (logged by hand)
 * counts at its average pace. Null when the run was shorter.
 */
export function bestOver(run: Pick<Run, "splits" | "distance_m" | "duration_s">, km: number): number | null {
  if (run.distance_m < km * 1000) return null;
  const splits = splitsOf(run);
  if (splits.length >= km) {
    let best = Infinity;
    for (let i = 0; i + km <= splits.length; i += 1) {
      const sum = splits.slice(i, i + km).reduce((a, b) => a + b, 0);
      if (sum < best) best = sum;
    }
    return Math.round(best);
  }
  return Math.round((run.duration_s * km * 1000) / run.distance_m);
}

export type Best = { km: number; seconds: number; date: string; runId: string };

/** The best time over each standard distance across some runs. */
export function bestEfforts(runs: Pick<Run, "id" | "date" | "splits" | "distance_m" | "duration_s">[]): Best[] {
  return BEST_DISTANCES.flatMap((km) => {
    let best: Best | null = null;
    for (const run of runs) {
      const seconds = bestOver(run, km);
      if (seconds !== null && (!best || seconds < best.seconds)) best = { km, seconds, date: run.date, runId: run.id };
    }
    return best ? [best] : [];
  });
}

/**
 * What a run beat: each standard distance it covered faster than every earlier run did.
 * The first time over a distance is not called a record, as there was nothing to beat.
 */
export function recordsIn(run: Run, earlier: Run[]): { km: number; seconds: number; beatBy: number; previousDate: string }[] {
  const before = bestEfforts(earlier.filter((r) => r.id !== run.id && r.started_at < run.started_at));
  return BEST_DISTANCES.flatMap((km) => {
    const mine = bestOver(run, km);
    const old = before.find((b) => b.km === km);
    return mine !== null && old && mine < old.seconds
      ? [{ km, seconds: mine, beatBy: old.seconds - mine, previousDate: old.date }]
      : [];
  });
}
