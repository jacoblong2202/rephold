import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

type Values = Record<string, unknown>;

/**
 * One write, described as plain data so it can wait on the phone when there is no
 * signal and be sent, in order, once there is.
 */
export type Op =
  | { table: string; kind: "insert"; row: Values }
  | { table: string; kind: "upsert"; row: Values | Values[]; onConflict: string; ignoreDuplicates?: boolean }
  | { table: string; kind: "update"; patch: Values; match: Record<string, string> }
  | { table: string; kind: "delete"; match: Record<string, string> };

export type Queued = {
  id: string;
  op: Op;
  /** The day whose completion to store again once this lands. */
  date?: string;
  recompute: boolean;
};

type Result = { error: { code?: string; message?: string } | null; status: number };

const KEY = "rephold.outbox.v1";

export function readOutbox(): Queued[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? (list as Queued[]) : [];
  } catch {
    return [];
  }
}

export function writeOutbox(list: Queued[]) {
  try {
    if (list.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage full or switched off: the change still shows, it just won't survive a restart.
  }
}

export async function runOp(supabase: SupabaseClient<Database>, op: Op): Promise<Result> {
  // Ops name their table as text, so they go through the client without its table types.
  const table = (supabase as unknown as SupabaseClient).from(op.table);
  if (op.kind === "insert") return table.insert(op.row);
  if (op.kind === "upsert") {
    return table.upsert(op.row, { onConflict: op.onConflict, ignoreDuplicates: op.ignoreDuplicates ?? false });
  }
  let query = op.kind === "update" ? table.update(op.patch) : table.delete();
  for (const [column, value] of Object.entries(op.match)) query = query.eq(column, value);
  return query;
}

/** True when a request never reached the server, as opposed to being refused by it. */
export const unreachable = (result: { error: unknown; status?: number }) =>
  Boolean(result.error) &&
  (result.status === 0 || (typeof navigator !== "undefined" && navigator.onLine === false));

/**
 * True when trying again later could work: no connection, a server having a bad moment,
 * or a sign-in that needs renewing. Anything else is the server saying no to the change
 * itself, and asking again would get the same answer.
 */
export const retryable = (result: { error: unknown; status?: number }) =>
  unreachable(result) ||
  (Boolean(result.error) &&
    result.status !== undefined &&
    (result.status >= 500 || [401, 408, 425, 429].includes(result.status)));

/** A row that is already there: an insert that landed before its reply was lost. */
export const alreadySaved = (result: Result) => result.error?.code === "23505";

// ── days to store again ─────────────────────────────────────────────────

/**
 * Days whose completion still has to be stored, kept on the phone until the server has
 * them. Without this, closing the app right after the last tick could lose the day.
 * Each carries a stamp, so a change made while one is being stored isn't forgotten.
 */
const DAYS_KEY = "rephold.days.v1";

export function readUnstoredDays(): Record<string, number> {
  try {
    const days: unknown = JSON.parse(localStorage.getItem(DAYS_KEY) ?? "{}");
    return days && typeof days === "object" && !Array.isArray(days) ? (days as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeUnstoredDays(days: Record<string, number>) {
  try {
    if (Object.keys(days).length === 0) localStorage.removeItem(DAYS_KEY);
    else localStorage.setItem(DAYS_KEY, JSON.stringify(days));
  } catch {
    // Not kept: the day is still stored now, it just isn't tried again after a restart.
  }
}

export function markDayUnstored(date: string) {
  const days = readUnstoredDays();
  writeUnstoredDays({ ...days, [date]: (days[date] ?? 0) + 1 });
}

/** Forgets a day once it is stored, unless it changed again in the meantime. */
export function markDayStored(date: string, stamp: number) {
  const days = readUnstoredDays();
  if (days[date] !== stamp) return;
  delete days[date];
  writeUnstoredDays(days);
}

export const forgetUnstoredDays = () => writeUnstoredDays({});
