"use client";

import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { inHue, tint, type Hue } from "@/lib/habitLook";

/** Undefined while loading, null when the load failed. */
export type Loaded<T> = T | null | undefined;

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
export const whole = (n: number) => Math.round(n).toLocaleString("en-GB");

/** A card on the You page. Tapping anywhere on it opens its pop-up. */
export function ProgressCard({
  hue,
  label,
  onOpen,
  action,
  className,
  delay = 0,
  children,
}: {
  /** The colour of this part of the app. */
  hue: Hue;
  /** The card in words, with its numbers. */
  label: string;
  onOpen: () => void;
  /** A button of its own in the corner, such as Log. */
  action?: ReactNode;
  className?: string;
  /** How long after the page it rises in, in milliseconds. */
  delay?: number;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "material tint rise-in relative transition-transform duration-300 ease-out-quint has-[>button:active]:scale-[0.98]",
        className,
      )}
      style={{ ...tint(hue), ...inHue(hue), animationDelay: `${delay}ms` }}
      aria-label={label}
    >
      {/* The whole card is the button. What's drawn on it lets taps through. */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${label}. Open the detail`}
        className="absolute inset-0 rounded-[inherit] active:bg-white/[0.03]"
      />
      <div className="pointer-events-none relative flex h-full flex-col">{children}</div>
      {action ? <div className="absolute right-4 top-4">{action}</div> : null}
    </section>
  );
}

/** A block inside a pop-up: flat on the grey, never glass on glass. */
export function Block({
  title,
  trailing,
  children,
  className,
}: {
  title?: string;
  trailing?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3 rounded-[24px] bg-white/[0.05] p-4", className)} aria-label={title}>
      {title ? (
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-headline font-semibold">{title}</h3>
          {trailing}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** A list inside a pop-up, where each row opens something. */
export function ListBlock({ title, caption, children }: { title: string; caption?: string; children: ReactNode }) {
  return (
    <section className="rounded-[24px] bg-white/[0.05] p-1.5" aria-label={title}>
      <div className="px-2.5 pb-1 pt-2.5">
        <h3 className="text-headline font-semibold">{title}</h3>
        {caption ? <p className="text-caption text-ink-2">{caption}</p> : null}
      </div>
      <ul>{children}</ul>
    </section>
  );
}

export const ROW =
  "pressable flex min-h-[56px] w-full items-center gap-3 rounded-[14px] px-2.5 text-left active:bg-fill-strong";

export function Loading({ label, className = "h-24" }: { label: string; className?: string }) {
  return (
    <div role="status" aria-label={label}>
      <Skeleton className={cn("w-full !rounded-[16px]", className)} />
    </div>
  );
}

export function Retry({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  return (
    <div className="pointer-events-auto flex items-center justify-between gap-3">
      <p className="text-callout text-ink-2">{children}</p>
      <button
        type="button"
        onClick={onRetry}
        className="pressable -my-2 min-h-11 shrink-0 rounded-full px-3 text-callout font-semibold text-ink"
      >
        Try again
      </button>
    </div>
  );
}

export type MiniBar = { value: number; on: boolean };

/** Small bars with nothing to press, for a card. `on` ones wear the colour, the rest stay quiet. */
export function MiniBars({
  bars,
  goal,
  color = "bg-accent",
  dim = "bg-white/20",
  className = "h-14",
}: {
  bars: MiniBar[];
  goal?: number | null;
  color?: string;
  dim?: string;
  className?: string;
}) {
  const max = Math.max(...bars.map((b) => b.value), goal ?? 0, 1);
  const many = bars.length > 13;
  return (
    <div className={cn("relative flex items-end", many ? "gap-[2px]" : "gap-1.5", className)} aria-hidden="true">
      {goal ? (
        <span
          className="absolute inset-x-0 border-t-[1.5px] border-dashed border-[#f0f0ea]/45"
          style={{ bottom: `${(goal / max) * 100}%` }}
        />
      ) : null}
      {bars.map((b, i) => (
        <span
          key={i}
          className={cn(
            "grow-up block flex-1",
            b.value === 0
              ? "rounded-full bg-white/10"
              : cn(many ? "rounded-[2px]" : "rounded-[3px]", b.on ? color : dim),
          )}
          style={{
            height: b.value === 0 ? 3 : `${Math.max((b.value / max) * 100, 6)}%`,
            animationDelay: `${Math.round((i / bars.length) * 320)}ms`,
          }}
        />
      ))}
    </div>
  );
}
