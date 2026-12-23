import { useSyncExternalStore } from "react";

/**
 * Two celebrations can be earned by one tap: finishing a workout can also be what makes
 * the day count. The workout's own screen goes first, and holds the day's until it is left.
 */
let held = false;
const listeners = new Set<() => void>();

export function holdDayMoment(on: boolean) {
  if (held === on) return;
  held = on;
  listeners.forEach((tell) => tell());
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};

export const useDayMomentHeld = () =>
  useSyncExternalStore(
    subscribe,
    () => held,
    () => false,
  );
