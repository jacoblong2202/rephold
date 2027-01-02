"use client";

import { animate, AnimatePresence, motion, useMotionValue } from "framer-motion";
import { ChevronLeft, X } from "@/components/ui/icons";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { cn } from "@/lib/cn";
import { IconButton } from "./Button";
import { holdPage } from "@/lib/scrollLock";

/** Pulled down this far, or flicked this fast (px a ms), the card closes. */
const CLOSE_AT = 110;
const CLOSE_SPEED = 0.6;
/** This near the top of the screen the card counts as full screen. */
const FULL_WITHIN = 66;

/**
 * A grey card that opens part-way up and grows to the full screen as it is scrolled.
 * The card and its content are one scroll: the first stretch raises the card, the rest
 * moves through it. Pulling down at the top closes it.
 *
 * `view` names what is showing. Going into an item and back keeps each one's place.
 */
export function GrowSheet({
  open,
  onClose,
  title,
  view = "",
  onBack,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  view?: string;
  /** Shown as a back arrow, for an item opened inside the card. */
  onBack?: () => void;
  children: ReactNode;
}) {
  return (
    <AnimatePresence>
      {open ? (
        <Card key="card" onClose={onClose} title={title} view={view} onBack={onBack}>
          {children}
        </Card>
      ) : null}
    </AnimatePresence>
  );
}

function Card({
  onClose,
  title,
  view,
  onBack,
  children,
}: {
  onClose: () => void;
  title: string;
  view: string;
  onBack?: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const gap = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const places = useRef(new Map<string, number>());
  const shown = useRef(view);
  const [full, setFull] = useState(false);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const letGo = holdPage();
    panel.current?.focus({ preventScroll: true });
    return () => {
      letGo();
      previous?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A sheet opened over this one takes the key first.
      if (e.key !== "Escape" || [...document.querySelectorAll('[role="dialog"]')].at(-1) !== panel.current) return;
      if (onBack) onBack();
      else onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onBack, onClose]);

  // A new view starts at its top, with the card as tall as it already was. Coming back returns to the same place.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || shown.current === view) return;
    const raised = Math.min(el.scrollTop, gap.current?.offsetHeight ?? 0);
    shown.current = view;
    el.scrollTop = places.current.get(view) ?? raised;
    panel.current?.focus({ preventScroll: true });
  }, [view]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el || !panel.current) return;
    places.current.set(shown.current, el.scrollTop);
    setFull(panel.current.getBoundingClientRect().top - el.getBoundingClientRect().top <= FULL_WITHIN);
  };

  // ── pulling down from the top ─────────────────────────────────────────
  const pull = useMotionValue(0);
  const touch = useRef<{ x: number; y: number; at: number; pulling: boolean | null } | null>(null);

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    const top = (scroller.current?.scrollTop ?? 1) <= 0;
    touch.current =
      e.touches.length === 1 && top ? { x: t.clientX, y: t.clientY, at: e.timeStamp, pulling: null } : null;
  };
  const onTouchMove = (e: TouchEvent) => {
    const from = touch.current;
    if (!from) return;
    const dx = e.touches[0].clientX - from.x;
    const dy = e.touches[0].clientY - from.y;
    // The first few pixels settle it: down is a pull, anything else is a scroll or a chart.
    if (from.pulling === null && Math.hypot(dx, dy) > 8) from.pulling = dy > Math.abs(dx) * 1.2;
    if (from.pulling) pull.set(Math.max(0, dy));
  };
  const onTouchEnd = (e: TouchEvent) => {
    const from = touch.current;
    touch.current = null;
    if (!from?.pulling) return;
    const distance = pull.get();
    if (distance > CLOSE_AT || (distance > 30 && distance / Math.max(e.timeStamp - from.at, 1) > CLOSE_SPEED))
      onClose();
    else animate(pull, 0, { type: "spring", stiffness: 420, damping: 40 });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center">
      <motion.div
        className="absolute inset-0 bg-black/60"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        aria-hidden="true"
      />
      <motion.div
        className="relative h-full w-full max-w-[430px]"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 420, damping: 40 }}
      >
        <motion.div
          ref={scroller}
          style={{ y: pull }}
          className="h-full snap-y snap-mandatory overflow-y-auto overscroll-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={onScroll}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
        >
          <div ref={gap} className="h-[20dvh] snap-start" onClick={onClose} aria-hidden="true" />
          <div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className={cn(
              "min-h-dvh snap-start scroll-mt-[env(safe-area-inset-top)] bg-sheet px-5 shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_-18px_48px_rgb(0_0_0/0.55)] transition-[border-radius] duration-200 !outline-none",
              full ? "rounded-t-none" : "rounded-t-sheet",
            )}
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 28px)" }}
          >
            <div
              className={cn(
                "sticky top-[env(safe-area-inset-top)] z-20 -mx-5 select-none bg-sheet px-5 pt-3 transition-[border-radius] duration-200",
                // Fills the strip behind the clock once the card reaches the top.
                "before:absolute before:inset-x-0 before:bottom-full before:h-[env(safe-area-inset-top)] before:bg-sheet before:transition-opacity",
                full
                  ? "rounded-t-none border-b border-line before:opacity-100"
                  : "rounded-t-sheet border-b border-transparent before:opacity-0",
              )}
            >
              <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-line-strong" aria-hidden="true" />
              <div className="flex items-center gap-3 pb-3">
                {onBack ? (
                  <IconButton label="Back" onClick={onBack}>
                    <ChevronLeft className="size-6" aria-hidden="true" />
                  </IconButton>
                ) : null}
                <h2 id={titleId} className="min-w-0 flex-1 truncate text-title2 font-semibold tracking-tight">
                  {title}
                </h2>
                <IconButton label="Close" onClick={onClose}>
                  <X className="size-5" aria-hidden="true" />
                </IconButton>
              </div>
            </div>
            <div key={view} className="fade-in pt-2">
              {children}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
