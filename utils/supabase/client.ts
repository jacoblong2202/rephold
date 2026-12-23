import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";

/**
 * A gym's one bar of signal can hold a request open for a minute. After this long it is
 * given up as unreachable, so the change goes in the queue and the screen moves on.
 * Sending it again later is safe: every row carries its own id.
 */
const GIVE_UP_MS = 12_000;

const impatientFetch: typeof fetch = async (input, init) => {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, GIVE_UP_MS);
  if (init?.signal?.aborted) stop();
  init?.signal?.addEventListener("abort", stop);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    init?.signal?.removeEventListener("abort", stop);
  }
};

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { global: { fetch: impatientFetch } },
  );
}
