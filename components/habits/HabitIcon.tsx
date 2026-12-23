import { createElement } from "react";
import { habitLook } from "@/lib/habitLook";

/** A habit's picture, from its name. Decorative: the name is always beside it. */
export function HabitIcon({ name, className }: { name: string; className?: string }) {
  return createElement(habitLook(name).icon, { className, strokeWidth: 2.2, "aria-hidden": true });
}
