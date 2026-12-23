import type { PlanItem } from "./plan";
import { bandLabel, estimate1rm, formatNumber, formatSet, fromKg, WEIGHT_STEP, type Unit } from "./units";

export type SetLike = { set_number: number; reps: number; weight_kg: number; band?: number | null };

/** A user's best lifts for one exercise before the session being logged. */
export type Bests = { maxWeight: number; best1rm: number; maxReps: number };

export type RecordKind = "weight" | "1rm" | "reps";

export const RECORD_LABEL: Record<RecordKind, string> = {
  weight: "Heaviest yet",
  "1rm": "Best estimated 1RM",
  reps: "Most reps yet",
};

export const recordLabel = (kind: RecordKind, timed = false) =>
  kind === "reps" && timed ? "Longest hold yet" : RECORD_LABEL[kind];

export const keyOf = (exercise: string, set: number) => `${exercise}#${set}`;

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The one set in this session that beats the lifter's history, if any.
 * Only counts when there is history to beat, so a first session isn't all records.
 */
export function findRecord(
  sets: SetLike[],
  best: Bests | undefined,
  timed = false,
): { set: number; kind: RecordKind } | null {
  if (!best || sets.length === 0) return null;
  const first = (score: (s: SetLike) => number) =>
    [...sets].sort((a, b) => score(b) - score(a) || a.set_number - b.set_number)[0];

  const heaviest = first((s) => Number(s.weight_kg));
  if (Number(heaviest.weight_kg) > best.maxWeight) return { set: heaviest.set_number, kind: "weight" };

  const strongest = first((s) => estimate1rm(s.weight_kg, s.reps));
  // A one-rep max means nothing for a hold, where the "reps" are seconds.
  if (!timed && best.best1rm > 0 && round1(estimate1rm(strongest.weight_kg, strongest.reps)) > best.best1rm) {
    return { set: strongest.set_number, kind: "1rm" };
  }

  if (best.maxWeight === 0 && sets.every((s) => Number(s.weight_kg) === 0)) {
    const most = first((s) => s.reps);
    if (most.reps > best.maxReps) return { set: most.set_number, kind: "reps" };
  }
  return null;
}

/** A fixed rule, not coaching: hit every target last time → add weight; otherwise add a rep. */
export function nextStepHint(prev: SetLike[] | undefined, item: PlanItem, unit: Unit, timed = false): string | null {
  if (!prev?.length) return null;
  const weightless = prev.every((s) => Number(s.weight_kg) === 0);
  if (timed) {
    return `Last time ${prev.map((s) => `${s.reps} s`).join(", ")}. Hold a few seconds longer where you can.`;
  }
  if (item.bodyweight && prev.some((s) => s.band)) {
    const sameBand = prev.every((s) => s.band === prev[0].band);
    const last = sameBand
      ? `${bandLabel(prev[0].band)} band × ${prev.map((s) => s.reps).join(", ")}`
      : prev.map((s) => formatSet(0, s.reps, unit, false, s.band)).join(", ");
    return `Last time ${last}. Add a rep, or go up a band once these feel easy.`;
  }
  if (item.bodyweight) {
    return `Last time × ${prev.map((s) => s.reps).join(", ")}. Add a rep where you can.`;
  }
  if (weightless) return null;

  const top = Math.max(...prev.map((s) => Number(s.weight_kg)));
  const topSets = prev.filter((s) => Number(s.weight_kg) === top);
  const shown = fromKg(top, unit);
  const hitEverySet =
    item.target_reps > 0 &&
    topSets.length === prev.length &&
    prev.length >= item.target_sets &&
    prev.every((s) => s.reps >= item.target_reps);

  if (hitEverySet) {
    const reps = Math.min(...prev.map((s) => s.reps));
    return `Last time ${formatNumber(shown)} × ${reps} on all sets. Try ${formatNumber(shown + WEIGHT_STEP[unit])}.`;
  }
  return `Last time ${formatNumber(shown)} × ${topSets.map((s) => s.reps).join(", ")}. Match it, then add a rep.`;
}

/** A running clock: "4:07", "48:12", "1:02:30". */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** Seconds a session has run, or ran. Null when the times make no sense (left open for days). */
export function sessionSeconds(startedAt: string, until: string | number | null): number | null {
  const end = typeof until === "number" ? until : until ? new Date(until).getTime() : Date.now();
  const seconds = Math.round((end - new Date(startedAt).getTime()) / 1000);
  return Number.isFinite(seconds) && seconds >= 0 && seconds <= 12 * 3600 ? seconds : null;
}

/**
 * Something everyday that weighs about as much as the total lifted. Null below a piano's worth,
 * where the comparison would be more deflating than fun.
 */
export function liftedLike(kg: number): string | null {
  const things: [number, string, string][] = [
    [12000, "double-decker bus", "double-decker buses"],
    [5000, "elephant", "elephants"],
    [1400, "family car", "family cars"],
    [450, "grand piano", "grand pianos"],
  ];
  const fit = things.find(([weight]) => kg >= weight);
  if (!fit) return null;
  const [weight, one, many] = fit;
  const count = Math.round((kg / weight) * 2) / 2;
  if (count === 1) return `About the weight of a${/^[aeiou]/.test(one) ? "n" : ""} ${one}.`;
  return `About the weight of ${count === 1.5 ? "one and a half" : count} ${many}.`;
}

/** "48 min", "1 h 12 min". Null when the times are missing or implausible. */
export function formatDuration(startedAt: string, completedAt: string | null): string | null {
  if (!completedAt) return null;
  const minutes = Math.round((new Date(completedAt).getTime() - new Date(startedAt).getTime()) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 360) return null;
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Weight × reps across sets. Timed holds are left out: their "reps" are seconds. */
export const totalVolumeKg = (
  sets: { reps: number; weight_kg: number; exercise_name?: string }[],
  isTimed?: (name: string) => boolean,
) =>
  sets.reduce(
    (sum, s) => (isTimed && s.exercise_name && isTimed(s.exercise_name) ? sum : sum + s.reps * Number(s.weight_kg)),
    0,
  );
