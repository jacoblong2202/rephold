/** Dates are handled as local-calendar ISO strings (YYYY-MM-DD), never as UTC instants. */

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fromISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(): string {
  return toISO(new Date());
}

export function addDays(iso: string, n: number): string {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** 0 = Sunday … 6 = Saturday. Matches Postgres extract(dow). */
export function weekdayOf(iso: string): number {
  return fromISO(iso).getDay();
}

/** Monday of the week containing `iso`. */
export function weekStart(iso: string): string {
  const dow = weekdayOf(iso);
  return addDays(iso, -((dow + 6) % 7));
}

export function weekDates(iso: string): string[] {
  const start = weekStart(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Monday-first display order of weekday numbers. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
export const WEEKDAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"] as const;
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const WEEKDAY_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const longFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const shortFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
const dayMonthFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

export const formatLong = (iso: string) => longFmt.format(fromISO(iso));
export const formatShort = (iso: string) => shortFmt.format(fromISO(iso));
export const formatDayMonth = (iso: string) => dayMonthFmt.format(fromISO(iso));
export const formatTime = (timestamp: string) => timeFmt.format(new Date(timestamp));

export function formatWeekdays(days: number[]): string {
  if (days.length === 0) return "Not scheduled";
  if (days.length === 7) return "Every day";
  return WEEK_ORDER.filter((d) => days.includes(d))
    .map((d) => WEEKDAY_SHORT[d])
    .join(" · ");
}
