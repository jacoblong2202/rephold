import {
  AlarmClock,
  Apple,
  Beef,
  Bike,
  BookOpen,
  Brain,
  CandyOff,
  CigaretteOff,
  Coffee,
  Droplet,
  Dumbbell,
  Footprints,
  Moon,
  NotebookPen,
  PersonStanding,
  Pill,
  Repeat2,
  ShowerHead,
  Smartphone,
  WineOff,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";

/** One colour per job: the day, each part of the app, and the neutral light behind pages that hold them all. */
export type Hue = "day" | "food" | "train" | "habit" | "weight" | "run" | "glow" | "signal";

/** The first match wins, so the more particular words come first. */
const LOOKS: [RegExp, LucideIcon][] = [
  [/\b(phone|screen|scroll|social)/i, Smartphone],
  [/\b(alcohol|drink(ing)?|beer|wine|booze|sober)\b/i, WineOff],
  [/\b(smok|vap|cigarette|nicotine)/i, CigaretteOff],
  [/\b(sugar|sweets?|snack|junk|chocolate)/i, CandyOff],
  [/\b(water|hydrat|litres?|liters?)/i, Droplet],
  [/\b(steps?|walk|run|jog)/i, Footprints],
  [/\b(wake|woke|up at|up by|alarm|early)/i, AlarmClock],
  [/\b(bed|sleep|asleep|nap|lights out)/i, Moon],
  [/\b(creatine|vitamin|omega|magnesium|zinc|iron|supplement|tablet|pill|fish oil|collagen|ashwagandha)/i, Pill],
  [/\b(stretch|mobility|yoga|posture|foam|physio|pilates)/i, PersonStanding],
  [/\b(read|book|pages?|study)/i, BookOpen],
  [/\b(meditat|breath|mindful|pray|calm)/i, Brain],
  [/\b(journal|write|diary|gratitude|plan)/i, NotebookPen],
  [/\b(shower|cold|ice|sauna)/i, ShowerHead],
  [/\b(protein|shake|meat)/i, Beef],
  [/\b(fruit|veg|greens|salad|fibre|eat)/i, Apple],
  [/\b(coffee|caffeine)/i, Coffee],
  [/\b(cycle|cycling|bike)/i, Bike],
  [/\b(press[- ]?ups?|push[- ]?ups?|pull[- ]?ups?|plank|abs|core|gym|train)/i, Dumbbell],
];

/** An icon from the habit's own name. Habits share one colour, so the icon tells them apart. */
export function habitLook(name: string): { icon: LucideIcon } {
  const found = LOOKS.find(([words]) => words.test(name));
  return { icon: found ? found[1] : Repeat2 };
}

/**
 * Recolours everything inside: its ticks, dots, bars and grids take this colour.
 */
export const inHue = (hue: Hue): CSSProperties =>
  ({
    "--color-accent": `var(--color-${hue})`,
    "--color-accent-dim": `color-mix(in oklab, var(--color-${hue}) 18%, transparent)`,
  }) as CSSProperties;

/** The light a `.tint` card carries in its corner. */
export const tint = (hue: Hue): CSSProperties =>
  ({ "--tint": `var(--color-${hue})` }) as CSSProperties;
