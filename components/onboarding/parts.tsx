"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { Check, Plus, Snowflake } from "@/components/ui/icons";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { IconButton } from "@/components/ui/Button";
import { Chip } from "@/components/ui/controls";
import { TickBox } from "@/components/ui/TickBox";
import { cn } from "@/lib/cn";
import { WEEK_ORDER, WEEKDAY_LETTER, WEEKDAY_LONG } from "@/lib/dates";
import { haptic, type Haptic } from "@/lib/haptics";

export const EASE = [0.22, 1, 0.36, 1] as const;

/** A screen's question, or on a reveal its answer. Focus lands here on each new screen. */
export function Heading({ title, body, eyebrow }: { title: ReactNode; body?: ReactNode; eyebrow?: string }) {
  return (
    <div className="space-y-2">
      {eyebrow ? <p className="text-callout font-semibold text-accent">{eyebrow}</p> : null}
      <h1 data-step-heading tabIndex={-1} className="text-balance text-title1 font-bold tracking-tight !outline-none">
        {title}
      </h1>
      {body ? <p className="text-body text-ink-2">{body}</p> : null}
    </div>
  );
}

/** Which way the steps are moving: 1 onwards, -1 back. */
export const StepDirection = createContext(1);

/**
 * A block that trails a little behind its screen as it slides in, then settles. `index`
 * makes each one in a list trail further. It is never faded out: a screen that arrives
 * empty and then fills reads as a flash.
 */
export function Rise({
  index = 0,
  className,
  children,
}: {
  index?: number;
  className?: string;
  children: ReactNode;
}) {
  const direction = useContext(StepDirection);
  return (
    <motion.div
      initial={{ x: (18 + index * 13) * direction }}
      animate={{ x: 0 }}
      transition={{ type: "spring", stiffness: 190, damping: 25 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Taps the phone in time with an animation: one tap at each number of seconds. Nothing
 * plays with reduced motion, where there is no animation to feel.
 */
export function useBeats(seconds: number[], kind: Haptic = "light", last: Haptic = kind) {
  const reduced = useReducedMotion();
  const beats = seconds.join(",");
  useEffect(() => {
    if (reduced || beats === "") return;
    const times = beats.split(",").map(Number);
    const timers = times.map((s, i) => setTimeout(() => haptic(i === times.length - 1 ? last : kind), s * 1000));
    return () => timers.forEach(clearTimeout);
  }, [beats, kind, last, reduced]);
}

/** One of a few answers, each a full-width tile. `multi` makes it one of several that can be on at once. */
export function ChoiceTile({
  title,
  selected,
  index = 0,
  multi,
  compact,
  disabled,
  onClick,
}: {
  title: string;
  selected: boolean;
  index?: number;
  multi?: boolean;
  /** For a long list, so every answer fits on one screen. */
  compact?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Rise index={index}>
      <motion.button
        type="button"
        role={multi ? "checkbox" : "radio"}
        aria-checked={selected}
        disabled={disabled}
        onClick={() => {
          if (!selected) haptic("medium");
          else if (multi) haptic("selection");
          onClick();
        }}
        initial={false}
        animate={{ scale: selected ? [1, 0.97, 1.02, 1] : 1 }}
        transition={{ duration: 0.32, ease: EASE }}
        className={cn(
          "flex w-full items-center gap-3 rounded-tile border px-4 text-left transition-colors duration-200 disabled:opacity-40",
          compact ? "min-h-[58px] py-2" : "min-h-[66px] py-3",
          selected ? "border-accent bg-accent-dim" : "border-line bg-fill active:bg-fill-strong",
        )}
      >
        <span className="min-w-0 flex-1 text-headline font-semibold">{title}</span>
        <TickBox checked={selected} size={26} />
      </motion.button>
    </Rise>
  );
}

/** A question answered by one tile. */
export function Choices<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  /** What a screen reader calls the group. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onPick: (value: T) => void;
}) {
  return (
    <div className="space-y-2.5" role="radiogroup" aria-label={label}>
      {options.map((o, i) => (
        <ChoiceTile key={o.value} index={i} title={o.label} selected={value === o.value} onClick={() => onPick(o.value)} />
      ))}
    </div>
  );
}

/** A number that runs up to its value once, then follows it. Still when motion is reduced. */
export function CountUp({
  value,
  format = (n) => n.toLocaleString("en-GB"),
  from = 0,
  duration = 0.6,
  className,
}: {
  value: number;
  format?: (n: number) => string;
  from?: number;
  duration?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const current = useMotionValue(reduced ? value : from);
  const text = useTransform(current, (n) => format(Math.round(n)));

  useEffect(() => {
    if (reduced) {
      current.set(value);
      return;
    }
    const controls = animate(current, value, { duration, ease: EASE });
    return () => controls.stop();
  }, [value, reduced, duration, current]);

  return (
    <span className={className}>
      <span className="sr-only">{format(value)}</span>
      <motion.span aria-hidden="true">{text}</motion.span>
    </span>
  );
}

export type PillState = "done" | "frozen" | "planned" | "rest";

/**
 * A week as seven pills, drawn like Today's week card. `today` is the weekday
 * number (0 = Sunday) to pick out, when there is one.
 */
export function WeekPills({
  states,
  today,
  label,
}: {
  /** Keyed by weekday number, 0 = Sunday. */
  states: Record<number, PillState>;
  today?: number;
  label: string;
}) {
  return (
    <ol className="grid grid-cols-7 gap-0.5" aria-label={label}>
      {WEEK_ORDER.map((d) => {
        const state = states[d] ?? "rest";
        const words = { done: "complete", frozen: "streak freeze used", planned: "workout planned", rest: "rest day" }[state];
        return (
          <li
            key={d}
            className={cn(
              "flex h-[72px] flex-col items-center justify-center gap-2 rounded-[18px] border",
              d === today ? "border-line-strong bg-fill-strong" : "border-transparent",
            )}
          >
            <span className={cn("text-caption font-semibold", d === today ? "text-accent" : "text-ink-3")} aria-hidden="true">
              {WEEKDAY_LETTER[d]}
            </span>
            <span className="sr-only">
              {WEEKDAY_LONG[d]}: {words}
            </span>
            <span className="grid size-7 place-items-center" aria-hidden="true">
              {state === "done" ? (
                <motion.span
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.22, ease: EASE }}
                  className="grid size-7 place-items-center rounded-full bg-accent text-on-accent"
                >
                  <Check className="size-4" strokeWidth={3} />
                </motion.span>
              ) : state === "frozen" ? (
                <span className="grid size-7 place-items-center rounded-full border-2 border-line-strong text-ink-2">
                  <Snowflake className="size-3.5" />
                </span>
              ) : state === "planned" ? (
                <span className="size-7 rounded-full border-2 border-line-strong" />
              ) : (
                <span className="size-1.5 rounded-full bg-ink-3" />
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Chips to pick from, with a field for adding your own. */
export function ChoiceGroup({
  title,
  hint,
  options,
  selected,
  full,
  onToggle,
  onAdd,
  placeholder,
}: {
  title: string;
  hint?: string;
  options: string[];
  selected: string[];
  full?: boolean;
  onToggle: (value: string) => void;
  onAdd: (value: string) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState("");
  const value = draft.trim();
  const canAdd = value.length > 0 && !full && !options.some((o) => o.toLowerCase() === value.toLowerCase());

  const add = () => {
    if (!canAdd) return;
    onAdd(value);
    setDraft("");
  };

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-headline font-semibold">{title}</h2>
        {hint ? <p className="text-callout text-ink-2">{hint}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = selected.includes(o);
          return (
            <Chip key={o} selected={on} onClick={() => onToggle(o)} disabled={!on && full}>
              {o}
            </Chip>
          );
        })}
      </div>
      <div className="flex gap-2">
        <input
          className="field"
          value={draft}
          maxLength={60}
          placeholder={placeholder}
          aria-label={placeholder}
          disabled={full}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          enterKeyHint="done"
          autoComplete="off"
        />
        <IconButton
          label={`Add to ${title.toLowerCase()}`}
          onClick={add}
          disabled={!canAdd}
          className="size-[52px] disabled:opacity-40"
        >
          <Plus className="size-5" aria-hidden="true" />
        </IconButton>
      </div>
    </section>
  );
}

/** A small titled block inside a screen. */
export function Block({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="px-1 text-headline font-semibold">{title}</h2>
      {hint ? <p className="px-1 pt-0.5 text-caption text-ink-2">{hint}</p> : null}
      <div className="pt-3">{children}</div>
    </section>
  );
}
