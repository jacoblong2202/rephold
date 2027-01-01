import type { Database } from "./database.types";

type Functions = Database["public"]["Functions"];

export type Group = Functions["my_groups"]["Returns"][number];
type TableRow = Functions["group_table"]["Returns"][number];

/** A member's week, placed in the table. */
export type Standing = TableRow & {
  /** The name to show: theirs, or a stand-in when they haven't set one. */
  shown: string;
  /** The share of this week's days that counted, 0 to 100. Null until a day could have counted. */
  pct: number | null;
  /** Place in the table, shared on a tie. Null without a score. */
  place: number | null;
};

/**
 * Orders a group's week: the highest share of days that counted first, then the longer
 * streak, then more workouts. People level on all three share a place. Anyone whose week
 * has nothing to count yet sits at the bottom without one.
 */
export function rank(rows: TableRow[]): Standing[] {
  const scored = rows.map((r) => ({
    ...r,
    shown: r.name?.trim() || "Someone",
    pct: r.days_due > 0 ? Math.round((Math.min(r.days_counted, r.days_due) / r.days_due) * 100) : null,
  }));
  scored.sort(
    (a, b) =>
      (b.pct ?? -1) - (a.pct ?? -1) ||
      b.streak - a.streak ||
      b.workouts - a.workouts ||
      a.shown.localeCompare(b.shown) ||
      a.user_id.localeCompare(b.user_id),
  );
  const level = (a: (typeof scored)[number], b: (typeof scored)[number]) =>
    a.pct === b.pct && a.streak === b.streak && a.workouts === b.workouts;
  const out: Standing[] = [];
  scored.forEach((r, i) => {
    const prev = out[i - 1];
    const place = r.pct === null ? null : prev && level(prev, r) ? prev.place : i + 1;
    out.push({ ...r, place });
  });
  return out;
}

/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** An eight-character code in two fours, which is easier to read out and type. */
export const shownCode = (code: string) => (code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code);

/** What to say for each way the database turns a group request down. */
export const GROUP_PROBLEM: Record<string, string> = {
  "too many groups": "You can be in 5 groups at most. Leave one to join another.",
  "group full": "That group is full. A group holds 12 people.",
  "too many tries": "Too many wrong codes. Try again in an hour.",
  "too many invites": "That's a lot of invites for one day. Try again tomorrow.",
  "not a member": "You're no longer in that group.",
};
