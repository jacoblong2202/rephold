/** Weights are always stored in kilograms. The unit only changes what's shown and typed. */
export type Unit = "kg" | "lb";

const LB_PER_KG = 2.2046226218;

/** One tap of the − / + buttons beside a weight. */
export const WEIGHT_STEP: Record<Unit, number> = { kg: 2.5, lb: 5 };

const round = (n: number, places: number) => {
  const f = 10 ** places;
  return Math.round(n * f) / f;
};

export const asUnit = (value: string | null | undefined): Unit => (value === "lb" ? "lb" : "kg");

/** Kilograms → the number to show. Pounds snap to the nearest half so 61.23 kg reads as 135 lb. */
export function fromKg(kg: number, unit: Unit): number {
  return unit === "kg" ? round(Number(kg), 2) : Math.round(Number(kg) * LB_PER_KG * 2) / 2;
}

/** A typed number in the display unit → kilograms for storage. */
export function toKg(value: number, unit: Unit): number {
  return unit === "kg" ? round(value, 2) : round(value / LB_PER_KG, 2);
}

/**
 * Pounds are shown to the half pound, so a weight read back off the screen and logged again
 * can come out up to 0.12 kg away from what was stored: 60 kg shows as 132.5 lb, which
 * stores as 60.1 kg. Weights this close are the same plates.
 */
export const SAME_PLATES_KG = 0.12;

/** True when `kg` is more weight than `than`, not the same plates read back in pounds. */
export const heavier = (kg: number, than: number) => Number(kg) - Number(than) > SAME_PLATES_KG;

/** "62.5", "135", never "62.50". */
export const formatNumber = (n: number) => String(round(n, 2));

/** "62.5 kg" / "135 lb". */
export function formatWeight(kg: number, unit: Unit): string {
  return `${fromKg(kg, unit).toLocaleString("en-GB", { maximumFractionDigits: 2 })} ${unit}`;
}

/** Resistance band levels, lightest first. A set stores 1–5, or nothing when no band was noted. */
const BAND_LABEL = ["Extra light", "Light", "Medium", "Heavy", "Extra heavy"];
const BAND_SHORT = ["X-light", "Light", "Medium", "Heavy", "X-heavy"];
export const BAND_MAX = BAND_LABEL.length;

/** "Extra heavy", or the compact "X-heavy" where space is tight. Null when the set has no band. */
export const bandLabel = (band: number | null | undefined, short = false) =>
  (band ? (short ? BAND_SHORT : BAND_LABEL)[band - 1] : null) ?? null;

/**
 * One logged set: "60 × 8", or "× 8" for a bodyweight set. Timed holds read "45 s"
 * or "20 × 45 s". A band set leads with its band: "Medium × 12".
 */
export function formatSet(kg: number, reps: number, unit: Unit, timed = false, band?: number | null): string {
  const count = timed ? `${reps} s` : String(reps);
  if (Number(kg) === 0) {
    const label = bandLabel(band, true);
    if (label) return `${label} × ${count}`;
    return timed ? count : `× ${count}`;
  }
  return `${formatNumber(fromKg(kg, unit))} × ${count}`;
}

/** Epley estimate of a one-rep max, in kilograms. */
export const estimate1rm = (kg: number, reps: number) => Number(kg) * (1 + reps / 30);
