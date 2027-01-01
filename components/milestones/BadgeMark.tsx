import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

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

/** One badge's picture: in colour once earned, grey and faint until then. */
export function BadgeMark({ id, earned, size = 76 }: { id: string; earned: boolean; size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small fixed artwork, kept as it was drawn
    <img
      src={`/badges/${id}.png`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn("shrink-0 select-none", !earned && "opacity-35 grayscale")}
    />
  );
}

/** The picture that stands for all the badges together, beside the streak. */
export function BadgesMark({ size }: { size: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small fixed artwork, kept as it was drawn
    <img src="/badges/badges.png" alt="" width={size} height={size} decoding="async" draggable={false} className="shrink-0 select-none" />
  );
}
