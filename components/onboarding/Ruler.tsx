"use client";

import { animate, motion, useMotionValue, useReducedMotion, useSpring, type AnimationPlaybackControls } from "framer-motion";
import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@/lib/cn";
import { haptic } from "@/lib/haptics";
import { EASE } from "./parts";

const STRIP_H = 96;
/** The strip counts as at rest once it has been still this long. */
const REST_MS = 120;
/** Ticks can fly past faster than the phone can tap, so they are thinned to this. */
const HAPTIC_GAP_MS = 28;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/**
 * A number set by sliding a ruler under a needle, like an old set of scales. It is a real
 * scrolling strip, so a flick carries on the way the phone's own lists do. Each mark taps
 * the phone, the number follows live, and tapping the number types one in exactly.
 *
 * `start` is read once. Give it a new `key` to start it somewhere else.
 */
export function Ruler({
  label,
  start,
  min,
  max,
  step,
  gap = 11,
  major = 10,
  mid = 5,
  unit,
  format,
  mark = format,
  typed = true,
  accent,
  onChange,
}: {
  /** What a screen reader calls it, e.g. "Weight today". */
  label: string;
  start: number;
  min: number;
  max: number;
  step: number;
  /** Pixels between marks. */
  gap?: number;
  /** Every how many marks is a long one with a number, and a middling one. */
  major?: number;
  mid?: number;
  unit?: string;
  format: (value: number) => string;
  /** The number under a long mark. */
  mark?: (value: number) => string;
  /** Whether the number can be typed as well. */
  typed?: boolean;
  accent?: boolean;
  onChange: (value: number) => void;
}) {
  const reduced = useReducedMotion();
  const count = Math.round((max - min) / step);
  const valueAt = (i: number) => Math.round((min + i * step) * 100) / 100;
  const indexOf = (v: number) => clamp(Math.round((v - min) / step), 0, count);
  /** Marks from zero to the first one, so the long ones land on round numbers wherever the ruler starts. */
  const offset = Math.round(min / step);

  const strip = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(() => clamp(start, min, max));
  /** What is in the box while it is being typed in, else null. */
  const [draft, setDraft] = useState<string | null>(null);

  // Everything below changes many times a second while sliding, so none of it is state.
  const move = useRef({
    index: indexOf(start),
    /** True once a person has moved the strip. Our own scrolling never changes the number. */
    byHand: false,
    touching: false,
    left: 0,
    at: 0,
    tapped: 0,
    drag: null as null | { x: number; left: number },
  });
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const glide = useRef<AnimationPlaybackControls>(undefined);
  const speed = useMotionValue(0);
  const tilt = useSpring(speed, { stiffness: 260, damping: 14 });

  const slideTo = (left: number, seconds: number) => {
    const el = strip.current;
    if (!el) return;
    glide.current?.stop();
    if (reduced || seconds === 0) {
      el.scrollLeft = left;
      return;
    }
    glide.current = animate(el.scrollLeft, left, {
      duration: seconds,
      ease: EASE,
      onUpdate: (x) => {
        el.scrollLeft = x;
      },
    });
  };

  // Open on the starting number, rolling in from a little way off so it is plain that it slides.
  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    const to = indexOf(start) * gap;
    if (reduced) {
      el.scrollLeft = to;
      return;
    }
    el.scrollLeft = Math.max(0, to - 190);
    const controls = animate(el.scrollLeft, to, {
      duration: 0.9,
      delay: 0.15,
      ease: EASE,
      onUpdate: (x) => {
        el.scrollLeft = x;
      },
    });
    glide.current = controls;
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival; a new start comes with a new key
  }, []);

  useEffect(() => () => clearTimeout(rest.current), []);

  const settle = () => {
    const el = strip.current;
    const m = move.current;
    speed.set(0);
    if (!el || !m.byHand || m.touching || m.drag) return;
    const home = m.index * gap;
    if (Math.abs(el.scrollLeft - home) > 0.5) slideTo(home, 0.18);
  };

  const onScroll = () => {
    const el = strip.current;
    if (!el) return;
    const m = move.current;
    const now = performance.now();
    const since = now - m.at;
    if (since > 0 && since < 100) speed.set(clamp(((m.left - el.scrollLeft) / since) * 9, -16, 16));
    m.left = el.scrollLeft;
    m.at = now;
    clearTimeout(rest.current);
    rest.current = setTimeout(settle, REST_MS);
    if (!m.byHand) return;

    const index = clamp(Math.round(el.scrollLeft / gap), 0, count);
    if (index === m.index) return;
    // Once as a long mark is reached, whichever way it is going, and not again on leaving it.
    const [was, is] = [(m.index + offset) / major, (index + offset) / major];
    const passedMajor = is > was ? Math.floor(is) > Math.floor(was) : Math.ceil(is) < Math.ceil(was);
    m.index = index;
    setValue(valueAt(index));
    onChange(valueAt(index));
    if (now - m.tapped >= HAPTIC_GAP_MS) {
      m.tapped = now;
      haptic(index === 0 || index === count ? "medium" : passedMajor ? "light" : "selection");
    }
  };

  const take = () => {
    if (draft !== null) {
      // Take the typed number first, and put the strip under it before it is slid.
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (strip.current) {
        glide.current?.stop();
        strip.current.scrollLeft = move.current.index * gap;
      }
    }
    glide.current?.stop();
    move.current.byHand = true;
  };

  // A mouse can't flick a scrolling strip, so it drags it, with the same carry on release.
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    take();
    if (e.pointerType !== "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    move.current.drag = { x: e.clientX, left: e.currentTarget.scrollLeft };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const { drag } = move.current;
    if (drag) e.currentTarget.scrollLeft = drag.left - (e.clientX - drag.x);
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const m = move.current;
    if (!m.drag) return;
    m.drag = null;
    const carry = clamp(speed.get() * -14, -240, 240);
    const to = clamp(Math.round((e.currentTarget.scrollLeft + carry) / gap), 0, count) * gap;
    slideTo(to, Math.abs(carry) > 20 ? 0.6 : 0.18);
  };

  const jump = (next: number) => {
    const v = clamp(next, min, max);
    const m = move.current;
    m.byHand = false;
    m.index = indexOf(v);
    setValue(v);
    onChange(v);
    slideTo(m.index * gap, 0.35);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const by: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: major, PageDown: -major };
    const to = e.key === "Home" ? 0 : e.key === "End" ? count : e.key in by ? move.current.index + by[e.key] : null;
    if (to === null) return;
    e.preventDefault();
    haptic("selection");
    jump(valueAt(clamp(to, 0, count)));
  };

  const finishTyping = () => {
    if (draft === null) return;
    const n = Number(draft.trim().replace(",", "."));
    setDraft(null);
    // Anything that isn't a number leaves the old one where it was.
    if (draft.trim() !== "" && Number.isFinite(n)) jump(Math.round(n * 10) / 10);
  };

  return (
    <div>
      {/* Sized here, not on the field: every input takes its type from what it sits in. */}
      <div className={cn("num text-center text-[6.5rem] font-bold leading-none", accent && "text-accent")}>
        {typed ? (
          <input
            className="block w-full bg-transparent text-center caret-accent !outline-none"
            value={draft ?? format(value)}
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            maxLength={5}
            aria-label={`${label}, typed`}
            onFocus={(e) => {
              glide.current?.stop();
              setDraft(format(value));
              const box = e.currentTarget;
              requestAnimationFrame(() => box.select());
            }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={finishTyping}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
        ) : (
          <p aria-hidden="true">{format(value)}</p>
        )}
      </div>
      {unit ? <p className="pt-1 text-center text-headline font-semibold text-ink-3">{unit}</p> : null}

      <div className="relative -mx-5 mt-5">
        <div
          ref={strip}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={`${format(value)}${unit ? ` ${unit}` : ""}`}
          onScroll={onScroll}
          onWheel={take}
          onTouchStart={() => {
            take();
            move.current.touching = true;
          }}
          onTouchEnd={() => {
            move.current.touching = false;
            clearTimeout(rest.current);
            rest.current = setTimeout(settle, REST_MS);
          }}
          onTouchCancel={() => {
            move.current.touching = false;
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
          className="ruler cursor-grab touch-pan-x select-none overflow-x-scroll overflow-y-hidden active:cursor-grabbing"
          style={{ height: STRIP_H }}
        >
          <div className="relative" style={{ width: `calc(100% + ${count * gap}px)`, height: STRIP_H }}>
            <Marks count={count} gap={gap} offset={offset} major={major} mid={mid} text={(i) => mark(valueAt(i))} signature={`${min}|${max}|${step}|${unit}`} />
          </div>
        </div>
        {/* The needle leans with the swing and springs upright, as a real one does. */}
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 h-[62px] w-1 rounded-full bg-accent shadow-[0_0_18px_color-mix(in_oklab,var(--color-accent)_55%,transparent)]"
          style={{ x: "-50%", rotate: reduced ? 0 : tilt, transformOrigin: "50% 0%" }}
        />
      </div>
    </div>
  );
}

/** Drawn once, as three paths, so hundreds of marks cost nothing to slide. */
const Marks = memo(
  function Marks({
    count,
    gap,
    offset,
    major,
    mid,
    text,
  }: {
    count: number;
    gap: number;
    offset: number;
    major: number;
    mid: number;
    text: (index: number) => string;
    signature: string;
  }) {
    const paths = { minor: "", mid: "", major: "" };
    const labels: number[] = [];
    for (let i = 0; i <= count; i++) {
      const x = i * gap + 20;
      if ((i + offset) % major === 0) {
        paths.major += `M${x} 2V50`;
        labels.push(i);
      } else if ((i + offset) % mid === 0) paths.mid += `M${x} 2V36`;
      else paths.minor += `M${x} 2V24`;
    }
    return (
      <svg
        aria-hidden="true"
        className="absolute top-0"
        style={{ left: `calc((100% - ${count * gap}px) / 2 - 20px)` }}
        width={count * gap + 40}
        height={STRIP_H}
        fill="none"
        strokeLinecap="round"
      >
        <path d={paths.minor} stroke="rgb(255 255 255 / 0.28)" strokeWidth="2" />
        <path d={paths.mid} stroke="rgb(255 255 255 / 0.45)" strokeWidth="2" />
        <path d={paths.major} stroke="rgb(255 255 255 / 0.8)" strokeWidth="2.5" />
        {labels.map((i) => (
          <text
            key={i}
            x={i * gap + 20}
            y={82}
            textAnchor="middle"
            fill="var(--color-ink-2)"
            style={{ font: "600 17px var(--font-num)" }}
          >
            {text(i)}
          </text>
        ))}
      </svg>
    );
  },
  (a, b) => a.signature === b.signature && a.gap === b.gap && a.count === b.count,
);
