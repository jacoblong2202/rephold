"use client";

import { useCallback, useEffect, useState } from "react";
import { haptic } from "@/lib/haptics";

/** Seconds to get into position between tapping start and the clock running. */
const LEAD_IN = 3;

type Hold = { key: string; startsAt: number; target: number };

/**
 * A stopwatch for one timed hold. It counts down a short lead-in, then counts up,
 * and buzzes once when the target is reached. Runs off a start time, so the count
 * stays right if the phone dims.
 */
export function useHoldTimer() {
  const [hold, setHold] = useState<Hold | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!hold) return;
    let leadLeft = LEAD_IN;
    let started = false;
    let reached = false;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      const offset = (t - hold.startsAt) / 1000;
      if (offset < 0) {
        const left = Math.ceil(-offset);
        if (left < leadLeft) {
          leadLeft = left;
          haptic("selection");
        }
        return;
      }
      if (!started) {
        started = true;
        haptic("medium");
      }
      if (!reached && hold.target > 0 && offset >= hold.target) {
        reached = true;
        haptic("success");
      }
    }, 200);
    return () => clearInterval(timer);
  }, [hold]);

  // Keep the screen on during a hold where the browser allows it; a plank outlasts most auto-locks.
  useEffect(() => {
    if (!hold || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let released = false;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock
      .request("screen")
      .then((sentinel) => {
        if (released) void sentinel.release();
        else lock = sentinel;
      })
      .catch(() => {
        // Not allowed here: the timer still runs, the screen just follows the phone's setting.
      });
    return () => {
      released = true;
      void lock?.release();
    };
  }, [hold]);

  const start = useCallback((key: string, target: number) => {
    const t = Date.now();
    haptic("selection");
    setNow(t);
    setHold({ key, startsAt: t + LEAD_IN * 1000, target });
  }, []);

  const cancel = useCallback(() => setHold(null), []);

  /** Ends the hold and returns the whole seconds held: 0 if the clock hadn't started yet. */
  const stop = useCallback(() => {
    if (!hold) return 0;
    setHold(null);
    return Math.max(0, Math.floor((Date.now() - hold.startsAt) / 1000));
  }, [hold]);

  const offset = hold ? (now - hold.startsAt) / 1000 : 0;
  return {
    /** The row being timed, as `keyOf(exercise, set)`. */
    active: hold?.key ?? null,
    target: hold?.target ?? 0,
    /** Seconds left before the clock starts; 0 once it's running. */
    leadIn: hold && offset < 0 ? Math.ceil(-offset) : 0,
    elapsed: hold ? Math.max(0, Math.floor(offset)) : 0,
    start,
    stop,
    cancel,
  };
}
