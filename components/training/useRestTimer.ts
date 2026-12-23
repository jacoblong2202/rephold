"use client";

import { useCallback, useEffect, useState } from "react";
import { haptic } from "@/lib/haptics";
import { setRestAlert } from "@/lib/reminders";

export type Rest = { endsAt: number; total: number; name: string };

/** The rest running for a session, for anything outside the session screen that shows it. */
export const readRest = (sessionId: string) => read(`rephold:rest:${sessionId}`);

function read(key: string): Rest | null {
  if (typeof window === "undefined") return null;
  try {
    const rest = JSON.parse(sessionStorage.getItem(key) ?? "null") as Rest | null;
    return rest && rest.endsAt > Date.now() ? rest : null;
  } catch {
    return null;
  }
}

function write(key: string, rest: Rest | null) {
  try {
    if (rest) sessionStorage.setItem(key, JSON.stringify(rest));
    else sessionStorage.removeItem(key);
  } catch {
    // Storage unavailable: the timer still runs, it just won't survive leaving the page.
  }
}

/** Countdown between sets. Runs off an end time, so it stays right if the phone sleeps. */
export function useRestTimer(sessionId: string | null) {
  const key = `rephold:rest:${sessionId ?? ""}`;
  const [rest, setRest] = useState<Rest | null>(() => read(key));
  const [now, setNow] = useState(() => Date.now());
  const [justDone, setJustDone] = useState(false);

  useEffect(() => {
    if (!rest) return;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= rest.endsAt) {
        haptic("success");
        write(key, null);
        setRest(null);
        setJustDone(true);
        setTimeout(() => setJustDone(false), 2600);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [rest, key]);

  // The phone app alerts at the same moment when this page can't: locked, or another app in front.
  useEffect(() => {
    setRestAlert(rest);
  }, [rest]);

  const start = useCallback(
    (seconds: number, name: string) => {
      if (seconds <= 0) return;
      const next = { endsAt: Date.now() + seconds * 1000, total: seconds, name };
      write(key, next);
      setNow(Date.now());
      setJustDone(false);
      setRest(next);
    },
    [key],
  );

  const skip = useCallback(() => {
    write(key, null);
    setRest(null);
  }, [key]);

  const extend = useCallback(
    (seconds: number) => {
      setRest((r) => {
        if (!r) return r;
        const next = { ...r, endsAt: r.endsAt + seconds * 1000, total: r.total + seconds };
        write(key, next);
        return next;
      });
    },
    [key],
  );

  const remaining = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;
  return { rest, remaining, justDone, start, skip, extend };
}
