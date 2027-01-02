/**
 * Haptic feedback. Inside the Expo shell this asks the native side for a real
 * Taptic Engine tap; in a plain browser it falls back to the Vibration API
 * (Android only: iOS Safari has no vibration support).
 */
export type Haptic = "selection" | "light" | "medium" | "heavy" | "success" | "warning" | "error";

const VIBRATION: Record<Haptic, number | number[]> = {
  selection: 8,
  light: 10,
  medium: 18,
  heavy: 30,
  success: [12, 70, 24],
  warning: [20, 90, 20],
  error: [28, 60, 28, 60, 28],
};

type Bridge = { postMessage: (message: string) => void };

/** When the last haptic was asked for, so a tap that has had its own is not given a second. */
let last = 0;

export function haptic(kind: Haptic = "light") {
  if (typeof window === "undefined") return;
  last = performance.now();
  const bridge = (window as unknown as { ReactNativeWebView?: Bridge }).ReactNativeWebView;
  if (bridge) {
    bridge.postMessage(JSON.stringify({ type: "haptic", kind }));
    return;
  }
  // Browsers refuse vibration before the first tap, and log a warning each time.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try {
    navigator.vibrate?.(VIBRATION[kind]);
  } catch {
    // Vibration blocked or unsupported: silently do nothing.
  }
}

/** Anything a finger can press: buttons, links, tabs, switches and the fields that open a picker. */
const PRESSABLE =
  'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="option"], summary, label, select, input[type="checkbox"], input[type="radio"], input[type="range"], input[type="file"], input[type="date"], input[type="time"]';
/** How close together two haptics count as the same tap. */
const SAME_TAP_MS = 120;

/**
 * Gives every press in the app a small tap. It listens once, for the whole page, after the
 * press's own handlers have run: a button that asked for its own haptic keeps that one, and
 * anything that asked for none gets the lightest there is. Returns what stops it listening.
 */
export function hapticOnEveryPress(): () => void {
  const onClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>(PRESSABLE) : null;
    if (!target || target.closest('[disabled], [aria-disabled="true"]')) return;
    if (performance.now() - last < SAME_TAP_MS) return;
    haptic("selection");
  };
  document.addEventListener("click", onClick);
  return () => document.removeEventListener("click", onClick);
}
