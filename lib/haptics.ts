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

export function haptic(kind: Haptic = "light") {
  if (typeof window === "undefined") return;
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
