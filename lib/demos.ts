import MAP from "./exerciseDemos.json";

/**
 * The 3D demo each exercise plays. The files sit in public/demos, copied there by
 * scripts/exercise-demos.mjs. The folder carries a version because phones keep its files
 * for a year: change it, and the script, if a file's contents ever change.
 */
export const DEMO_BASE = "/demos/v1";

export type Demo = {
  /** The clip to play. */
  id: string;
  /** Said under the demo when it differs from the exercise: "Shown with a cable". */
  note?: string;
};

export type DemoBody = "male" | "female";

const BY_NAME = new Map(
  Object.entries(MAP as Record<string, string | string[]>).map(([name, value]) => [
    name.toLowerCase(),
    typeof value === "string" ? { id: value } : { id: value[0], note: value[1] },
  ]),
);

/** Null for the user's own exercises and the few built-in ones without a demo. */
export const demoFor = (name: string): Demo | null => BY_NAME.get(name.trim().toLowerCase()) ?? null;
