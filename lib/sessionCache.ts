import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Row } from "./database.types";
import { readOutbox } from "./outbox";
import type { Bests } from "./session";

/**
 * What a workout needs to open with no signal: the session in progress as it was last
 * seen, and last time's sets for the workouts planned today.
 */
type SetLog = Row<"set_logs">;
type Session = Row<"workout_sessions">;
type Client = SupabaseClient<Database>;

export type SessionCopy = {
  session: Session;
  logs: SetLog[];
  previous: Map<string, SetLog[]>;
  bests: Map<string, Bests>;
};
type History = Pick<SessionCopy, "previous" | "bests">;

const SESSION_KEY = "rephold.session.v1";
const HISTORY_KEY = "rephold.history.v1";

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or switched off: the workout then needs a connection to open.
  }
}

/** The most recent earlier session's sets for each exercise. Null when the server didn't answer. */
export async function fetchPreviousSets(
  supabase: Client,
  names: string[],
  before: string,
  exceptSession?: string,
): Promise<Map<string, SetLog[]> | null> {
  const latest = new Map<string, SetLog[]>();
  if (names.length === 0) return latest;
  let query = supabase.from("set_logs").select("*").in("exercise_name", names).lt("created_at", before);
  if (exceptSession) query = query.neq("session_id", exceptSession);
  const prev = await query.order("created_at", { ascending: false }).limit(400);
  if (prev.error) return null;
  const sessionFor = new Map<string, string>();
  for (const l of prev.data) {
    if (!sessionFor.has(l.exercise_name)) sessionFor.set(l.exercise_name, l.session_id);
    if (sessionFor.get(l.exercise_name) !== l.session_id) continue;
    latest.set(l.exercise_name, [...(latest.get(l.exercise_name) ?? []), l]);
  }
  latest.forEach((list) => list.sort((a, b) => a.set_number - b.set_number));
  return latest;
}

/**
 * The most reps done at each weight, for each exercise, in sessions before this one. It is what a
 * record at a given weight is measured against. Null when the server didn't answer.
 */
export async function fetchRepsAt(
  supabase: Client,
  names: string[],
  before: string,
  exceptSession?: string,
): Promise<Map<string, [number, number][]> | null> {
  const found = new Map<string, Map<number, number>>();
  if (names.length === 0) return new Map();
  const PAGE = 1000;
  for (let page = 0; page < 4; page++) {
    let query = supabase
      .from("set_logs")
      .select("exercise_name, weight_kg, reps")
      .in("exercise_name", names)
      .gt("weight_kg", 0)
      .lt("created_at", before);
    if (exceptSession) query = query.neq("session_id", exceptSession);
    const rows = await query.order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
    if (rows.error) return null;
    for (const r of rows.data) {
      const at = found.get(r.exercise_name) ?? new Map<number, number>();
      const kg = Number(r.weight_kg);
      at.set(kg, Math.max(at.get(kg) ?? 0, r.reps));
      found.set(r.exercise_name, at);
    }
    if (rows.data.length < PAGE) break;
  }
  return new Map([...found].map(([name, at]) => [name, [...at]]));
}

type StoredHistory = { previous: [string, SetLog[]][]; bests: [string, Bests][] };

/** Keeps last time's numbers for today's workouts, ready for a gym with no signal. */
export async function keepHistory(supabase: Client, names: string[]) {
  const [previous, records] = await Promise.all([
    fetchPreviousSets(supabase, names, new Date().toISOString()),
    supabase.from("exercise_records").select("*").in("exercise_name", names),
  ]);
  if (!previous || records.error) return;
  const bests = records.data.flatMap((r): [string, Bests][] =>
    r.exercise_name === null
      ? []
      : [
          [
            r.exercise_name,
            { maxWeight: Number(r.max_weight_kg), best1rm: Number(r.best_est_1rm_kg), maxReps: Number(r.max_reps) },
          ],
        ],
  );
  write(HISTORY_KEY, { previous: [...previous], bests } satisfies StoredHistory);
}

export function keptHistory(): History {
  const kept = read<StoredHistory>(HISTORY_KEY);
  return { previous: new Map(kept?.previous ?? []), bests: new Map(kept?.bests ?? []) };
}

type StoredSession = { session: Session; logs: SetLog[] } & StoredHistory;

export function keepSession({ session, logs, previous, bests }: SessionCopy) {
  write(SESSION_KEY, { session, logs, previous: [...previous], bests: [...bests] } satisfies StoredSession);
}

/** True while the session itself is still waiting to be sent, so the server has never heard of it. */
export const sessionIsWaiting = (id: string) =>
  readOutbox().some(({ op }) => op.table === "workout_sessions" && op.kind === "insert" && op.row.id === id);

/** Sets logged, changed or removed since, that are still waiting to be sent. */
function withWaiting(id: string, logs: SetLog[]): SetLog[] {
  const byId = new Map(logs.map((l) => [l.id, l]));
  for (const { op } of readOutbox()) {
    if (op.table !== "set_logs") continue;
    if (op.kind === "upsert" && !Array.isArray(op.row) && op.row.session_id === id) {
      byId.set(String(op.row.id), op.row as SetLog);
    } else if (op.kind === "delete" || op.kind === "update") {
      for (const [key, l] of byId) {
        if (!Object.entries(op.match).every(([column, value]) => String(l[column as keyof SetLog]) === value)) continue;
        // A removed set moves the ones after it up a number.
        if (op.kind === "update") byId.set(key, { ...l, ...(op.patch as Partial<SetLog>) });
        else byId.delete(key);
      }
    }
  }
  return [...byId.values()];
}

/**
 * The session as this phone knows it, for when the server can't be reached. `known` is
 * the row the app already has. Null when there isn't enough to show it truthfully.
 */
export function localSession(id: string, known: Session | undefined): SessionCopy | null {
  const kept = read<StoredSession>(SESSION_KEY);
  if (kept?.session?.id === id) {
    return {
      session: { ...kept.session, completed_at: known?.completed_at ?? kept.session.completed_at },
      logs: withWaiting(id, kept.logs),
      previous: new Map(kept.previous),
      bests: new Map(kept.bests),
    };
  }
  // A session started here with no signal: every set it has is in the queue.
  if (known && sessionIsWaiting(id)) return { session: known, logs: withWaiting(id, []), ...keptHistory() };
  return null;
}

export function clearSessionCopies() {
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Nothing to clear.
  }
}
