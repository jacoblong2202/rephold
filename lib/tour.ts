import { useSyncExternalStore } from "react";

/** The short tutorial on Today. It is due once, right after setup, and whenever it is asked for again. */
const KEY = "rephold.tour.v1";
const CHANGED = "rephold:tour";
/** Sent as the tutorial moves on, naming the part it is about to light, so a page can bring that part on screen. */
export const TOUR_STOP = "rephold:tour-stop";

// Kept here too, so it still runs where the phone won't let anything be stored.
let due = false;

function read(): boolean {
  if (due) return true;
  try {
    return localStorage.getItem(KEY) === "due";
  } catch {
    return false;
  }
}

export function setTourDue(next: boolean) {
  due = next;
  try {
    if (next) localStorage.setItem(KEY, "due");
    else localStorage.removeItem(KEY);
  } catch {
    // Not kept: `due` covers this visit.
  }
  window.dispatchEvent(new Event(CHANGED));
}

const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGED, notify);
  return () => window.removeEventListener(CHANGED, notify);
};

export const useTourDue = () => useSyncExternalStore(subscribe, read, () => false);
