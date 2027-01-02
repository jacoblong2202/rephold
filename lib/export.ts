import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/** Everything a person has put into RepHold, table by table. The order is the order in the file. */
const TABLES = [
  "profiles",
  "workouts",
  "workout_exercises",
  "workout_moves",
  "workout_sessions",
  "set_logs",
  "custom_exercises",
  "protein_logs",
  "saved_meals",
  "habits",
  "habit_logs",
  "body_weights",
  "run_plans",
  "runs",
  "progress_photos",
  "day_status",
] as const;

/** Photos are stored as long strings of image data. They would swamp the file, so they are left out. */
const LEFT_OUT = new Set(["thumb", "avatar"]);
const PAGE = 1000;

type Rows = Record<string, unknown>[];
export type Export = {
  app: "RepHold";
  exported_at: string;
  note: string;
  tables: Record<string, Rows>;
};

/**
 * Reads every row the signed-in person owns. The database only ever hands back their own
 * rows, so there is nothing to filter here. Null if any table couldn't be read: half an
 * export would look like lost data.
 */
export async function collectExport(supabase: SupabaseClient<Database>): Promise<Export | null> {
  const tables: Record<string, Rows> = {};
  for (const table of TABLES) {
    const rows: Rows = [];
    for (let from = 0; ; from += PAGE) {
      // Tables are named as text here, so they go through the client without its table types.
      const { data, error } = await (supabase as unknown as SupabaseClient)
        .from(table)
        .select("*")
        .range(from, from + PAGE - 1);
      if (error || !data) return null;
      for (const row of data as Rows) {
        rows.push(Object.fromEntries(Object.entries(row).filter(([key]) => !LEFT_OUT.has(key))));
      }
      if (data.length < PAGE) break;
    }
    tables[table] = rows;
  }
  return {
    app: "RepHold",
    exported_at: new Date().toISOString(),
    note: "Weights are in kilograms. Photos are left out.",
    tables,
  };
}

/**
 * Hands the file to the person: the phone's share sheet where there is one that takes files,
 * else a plain download. False when this browser offers neither.
 */
export async function deliverExport(data: Export, day: string): Promise<boolean> {
  const name = `rephold-${day}.json`;
  const text = JSON.stringify(data, null, 2);
  try {
    const file = new File([text], name, { type: "application/json" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "RepHold data" });
      return true;
    }
  } catch (error) {
    // Closing the share sheet without choosing is not a failure.
    if (error instanceof DOMException && error.name === "AbortError") return true;
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  } catch {
    return false;
  }
}
