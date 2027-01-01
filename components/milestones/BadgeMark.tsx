import { Dumbbell, Flame, Star, Utensils, type LucideProps } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { BadgeKind } from "@/lib/badges";

/** Each kind of badge has its own icon and, once earned, its own colour. */
const KIND: Record<BadgeKind, { icon: ComponentType<LucideProps>; color: string }> = {
  streak: { icon: Flame, color: "#ff6a3d" },
  workout: { icon: Dumbbell, color: "#88d4c3" },
  best: { icon: Star, color: "#a99af0" },
  meal: { icon: Utensils, color: "#e8ae72" },
};

const HEX = "polygon(50% 0, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)";

/** The six-sided shape every badge sits on. */
export function Hex({ size, className, color, children }: { size: number; className?: string; color?: string; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={cn("grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size, clipPath: HEX, background: color }}
    >
      {children}
    </span>
  );
}

/** One badge: coloured once earned, grey until then. */
export function BadgeMark({ kind, earned, size = 68 }: { kind: BadgeKind; earned: boolean; size?: number }) {
  const { icon: Icon, color } = KIND[kind];
  return (
    <Hex size={size} color={earned ? color : "rgb(245 245 242 / 0.1)"} className={earned ? "text-[#10130f]" : "text-ink-3"}>
      <Icon style={{ width: size * 0.38, height: size * 0.38 }} strokeWidth={2.2} />
    </Hex>
  );
}
