import { useEffect, useSyncExternalStore } from "react";

/**
 * Opening the app. The splash (`components/Splash.tsx`) is in the page's own HTML, so it
 * is on screen before anything else. It leaves once its mark has drawn and the first
 * screen has what it needs, and that screen then loads in under it.
 *
 * `<html data-launch>` carries the step for the stylesheet: unset while the splash
 * shows, "in" while the first screen arrives, "done" from then on. A tap from tab to tab
 * never sees any of this: it only happens on a fresh load.
 */
type Phase = "splash" | "in" | "done";

/** How long the first screen takes to settle in. The slower launch timings apply until then. */
const SETTLE_MS = 1600;
/** Nothing holds the splash longer than this after the page starts loading. */
const GIVE_UP_MS = 6000;

let phase: Phase = "splash";
const listeners = new Set<() => void>();

function move(next: Exclude<Phase, "splash">) {
  phase = next;
  document.documentElement.dataset.launch = next;
  for (const notify of listeners) notify();
}

function launch() {
  if (phase !== "splash") return;
  move("in");
  setTimeout(() => move("done"), SETTLE_MS);
}

let drawn: Promise<unknown> | null = null;
/** Settles once the splash has finished drawing its mark. At once where there is no motion to wait for. */
function splashDrawn(): Promise<unknown> {
  drawn ??= Promise.allSettled(
    (document.querySelector("#splash .mark")?.getAnimations?.({ subtree: true }) ?? []).map((a) => a.finished),
  );
  return drawn;
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

/** True while the first screen is loading in, for anything that should arrive a beat later than usual. */
export const isLaunching = () => phase === "in";

/**
 * Lets the splash go once `ready`. False until then, so the first screen can hold its
 * entrance for the moment it is uncovered.
 */
export function useLaunch(ready: boolean): boolean {
  const launched = useSyncExternalStore(
    subscribe,
    () => phase !== "splash",
    () => false,
  );

  useEffect(() => {
    if (phase !== "splash") return;
    let live = true;
    const go = () => {
      if (live) launch();
    };
    if (ready) void splashDrawn().then(go);
    const giveUp = setTimeout(go, Math.max(0, GIVE_UP_MS - performance.now()));
    return () => {
      live = false;
      clearTimeout(giveUp);
    };
  }, [ready]);

  return launched;
}
