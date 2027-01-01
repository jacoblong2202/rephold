"use server";

import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/database.types";

export type JoinState = { status: "idle" | "done" | "error"; message?: string };

/** The pages that carry the form. The list records which one an address was left on. */
export type JoinSource = "welcome" | "waitlist";

const Email = z.email().max(254);

/**
 * Adds an address to the landing page's list. It always signs in as nobody: the table takes
 * inserts from anyone and can't be read back, so there is nothing here to protect with a session.
 */
export async function joinWaitlist(_previous: JoinState, form: FormData): Promise<JoinState> {
  // A field no person can see. Anything that fills it in is told it worked and is dropped.
  if (form.get("company")) return { status: "done" };

  const parsed = Email.safeParse(String(form.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { status: "error", message: "That doesn't look like an email address." };

  const source: JoinSource = form.get("source") === "waitlist" ? "waitlist" : "welcome";

  const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { error } = await supabase.from("waitlist").insert({ email: parsed.data, source });

  // Already on the list reads the same as newly added, so the form can't be used to check an address.
  if (error && error.code !== "23505") {
    console.error(`waitlist: ${error.code} ${error.message}`);
    return { status: "error", message: "That didn't save. Try again in a moment." };
  }
  return { status: "done" };
}
