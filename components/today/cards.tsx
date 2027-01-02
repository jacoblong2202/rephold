"use client";

import { RollingNumber } from "@/components/ui/motion";
import { Droplet, Drumstick, Snowflake, Wheat } from "@/components/ui/icons";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { WEEKDAY_LONG, weekdayOf } from "@/lib/dates";
import { inHue } from "@/lib/habitLook";

// ─────────────────────────────────────────────────────────── nutrition ──

/** What each macro is drawn in on Today, so the three read apart at a glance. */
export const MACRO = {
  protein: { name: "Protein", color: "#e8ae72", icon: Drumstick },
  carbs: { name: "Carbs", color: "#a99af0", icon: Wheat },
  fat: { name: "Fat", color: "#86d79a", icon: Droplet },
} as const;

/**
 * A dial: three quarters of a circle, open at the bottom, filled as far as `value` (0 to 1),
 * with whatever it is given sitting in the middle.
 */
export function Gauge({
  value,
  size,
  stroke,
  color,
  children,
}: {
  value: number;
  size: number;
  stroke: number;
  color: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const round = 2 * Math.PI * r;
  const sweep = round * 0.75;
  const share = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rotate-[135deg]">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgb(245 245 242 / 0.14)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${sweep} ${round}`}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${sweep * share} ${round}`}
          opacity={share > 0 ? 1 : 0}
          className="transition-[stroke-dasharray,opacity] duration-700 ease-out-quint"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** One macro: how much is left of its goal, and a dial of how far it has got. */
export function MacroTile({ kind, total, goal }: { kind: keyof typeof MACRO; total: number; goal: number | null }) {
  const { name, color, icon: Icon } = MACRO[kind];
  const left = goal === null ? null : goal - total;
  const shown = Math.round(left === null ? total : Math.abs(left));
  const word = left === null ? "eaten" : left >= 0 ? "left" : "over";
  return (
    <li
      className="flex min-w-0 flex-col items-center rounded-[18px] bg-[rgb(245_245_242/0.05)] px-1 pb-3 pt-2.5"
      aria-label={`${name}: ${shown} grams ${word}${goal === null ? "" : ` of ${goal}`}`}
    >
      <p className="num text-[1.125rem] leading-6" aria-hidden="true">
        <RollingNumber value={shown} />g
      </p>
      <p className="w-full truncate text-center text-xs leading-4 text-ink-2" aria-hidden="true">
        {name} {word}
      </p>
      <div className="pt-2">
        <Gauge value={goal ? total / goal : 0} size={52} stroke={5} color={color}>
          <Icon className="size-[18px]" style={{ color }} strokeWidth={2} />
        </Gauge>
      </div>
    </li>
  );
}

// ────────────────────────────────────────────────────────────── freeze ──

export function FreezeOffer({
  dates,
  streak,
  onUse,
  onDismiss,
}: {
  /** The missed days, oldest first. The last one is always yesterday. */
  dates: string[];
  streak: number;
  onUse: () => void;
  onDismiss: () => void;
}) {
  return (
    <section className="pane space-y-3" style={inHue("day")} aria-label="Streak freeze">
      <div className="flex items-start gap-3">
        <span className="round grid size-11 shrink-0 place-items-center rounded-full text-ink">
          <Snowflake className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-body font-semibold leading-5">Hold your {streak}-day streak</h2>
          <p className="pt-0.5 text-caption leading-[18px] text-ink-2">
            {dates.length === 1
              ? "Yesterday is still open. A freeze can cover it."
              : `${WEEKDAY_LONG[weekdayOf(dates[0])]} and yesterday are still open. Two freezes can cover them.`}{" "}
            You get two a week.
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button onClick={onUse} size="sm" className="flex-1">
          {dates.length === 1 ? "Use a freeze" : "Use two freezes"}
        </Button>
        <Button onClick={onDismiss} size="sm" variant="ghost" className="flex-1">
          Not now
        </Button>
      </div>
    </section>
  );
}
