import { estimate1rm, formatSet, type Unit } from "./units";

export type SetLike = { set_number: number; reps: number; weight_kg: number; band?: number | null };

/** A user's best lifts for one exercise before the session being logged. */
export type Bests = {
  maxWeight: number;
  best1rm: number;
  maxReps: number;
  /** The most reps done at each weight before, as [kg, reps]. Left out when it couldn't be fetched. */
  repsAt?: [number, number][];
};

export type RecordKind = "weight" | "1rm" | "reps" | "volume";

export const RECORD_LABEL: Record<RecordKind, string> = {
  weight: "Heaviest yet",
  "1rm": "Best estimated 1RM",
  volume: "Most reps at this weight",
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

  // A set counts against every set done before at that weight or heavier: more reps than any
  // of them is a record, and of several the one that moved the most (weight × reps) is shown.
  if (!timed && best.repsAt) {
    const before = (kg: number) =>
      best.repsAt!.reduce((most, [w, reps]) => (w >= kg - 0.001 ? Math.max(most, reps) : most), 0);
    const beaten = sets.filter((s) => Number(s.weight_kg) > 0 && s.reps > before(Number(s.weight_kg)));
    if (beaten.length > 0) {
      const top = [...beaten].sort(
        (a, b) => Number(b.weight_kg) * b.reps - Number(a.weight_kg) * a.reps || a.set_number - b.set_number,
      )[0];
      return { set: top.set_number, kind: "volume" };
    }
    if (best.maxWeight > 0) return null;
  }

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

/** Last time's sets, one short label each: "91 × 10", "× 12", "45 s", "Heavy × 8". */
export const lastTimeSets = (prev: SetLike[] | undefined, unit: Unit, timed = false): string[] =>
  (prev ?? []).map((s) => formatSet(s.weight_kg, s.reps, unit, timed, s.band));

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
