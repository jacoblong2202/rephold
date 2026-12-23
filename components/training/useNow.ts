"use client";

import { useEffect, useState } from "react";

/** The time, refreshed every second while `running`. For clocks that count on screen. */
export function useNow(running = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 1000);
    // A phone that slept catches up the moment it is looked at again.
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running]);
  return now;
}
