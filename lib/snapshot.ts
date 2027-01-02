import type { AppData } from "./store";

/**
 * The last data the app had on screen, kept on the phone so it can open with no
 * signal. It belongs to whoever is signed in, and signing out removes it.
 */
const KEY = "rephold.snapshot.v1";

/** Photo thumbnails are most of the size and none of the use, so they are left out. */
const slim = (data: AppData): AppData => ({
  ...data,
  savedMeals: data.savedMeals.map((m) => ({ ...m, thumb: null })),
  proteinLogs: data.proteinLogs.map((l) => ({ ...l, thumb: null })),
  // The line a run followed is loaded when the run is opened.
  runs: data.runs.map((r) => ({ ...r, route: undefined })),
});

export function saveSnapshot(data: AppData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(slim(data)));
  } catch {
    // Storage full or switched off: the app just needs a connection to open.
  }
}

export function readSnapshot(): AppData | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<AppData> | null;
    if (!saved || typeof saved.userId !== "string" || !saved.profile) return null;
    const lists = [
      saved.workouts,
      saved.moves,
      saved.customExercises,
      saved.savedMeals,
      saved.proteinLogs,
      saved.sessions,
      saved.days,
      saved.bodyWeights,
    ];
    if (!lists.every(Array.isArray)) return null;
    // A copy kept before running was added has no runs in it.
    return {
      ...(saved as AppData),
      runs: Array.isArray(saved.runs) ? saved.runs.map((r) => ({ ...r, route: undefined })) : [],
      runPlans: Array.isArray(saved.runPlans) ? saved.runPlans : [],
    };
  } catch {
    return null;
  }
}

export function clearSnapshot() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
