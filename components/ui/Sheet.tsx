"use client";

import { AnimatePresence, motion, useDragControls } from "framer-motion";
import { X } from "@/components/ui/icons";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IconButton } from "./Button";
import { holdPage } from "@/lib/scrollLock";

/**
 * How much of the bottom of the screen the on-screen keyboard is covering, in pixels. A phone
 * lays the keyboard over the page without resizing it, so anything pinned to the bottom edge
 * has to be lifted by this much to stay in view.
 */
export function useKeyboardInset(active: boolean) {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const view = window.visualViewport;
    if (!active || !view) return;
    const measure = () => setInset(Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop)));
    measure();
    view.addEventListener("resize", measure);
    view.addEventListener("scroll", measure);
    return () => {
      view.removeEventListener("resize", measure);
      view.removeEventListener("scroll", measure);
      setInset(0);
    };
  }, [active]);
  return inset;
}

/** Bottom sheet. Glass tier: it floats above content, so its contents use fills. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const drag = useDragControls();
  const keyboard = useKeyboardInset(open);
  // The latest onClose, without making the effect below depend on it. Most callers pass a new
  // function on every render, and a screen that redraws each second (a running workout's clock)
  // would otherwise re-run that effect each second and pull focus out of the field being typed in.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  // The field being typed in is brought to the middle of what is left of the sheet, once the
  // keyboard has finished coming up.
  useEffect(() => {
    if (!open) return;
    const reveal = () => {
      const field = document.activeElement;
      if (field instanceof HTMLElement && panelRef.current?.contains(field) && field.matches("input, textarea, select")) {
        field.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    };
    const onFocus = () => window.setTimeout(reveal, 320);
    const panel = panelRef.current;
    panel?.addEventListener("focusin", onFocus);
    if (keyboard > 0) reveal();
    return () => panel?.removeEventListener("focusin", onFocus);
  }, [open, keyboard]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    const letGo = holdPage();
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      letGo();
      if (previous?.isConnected) previous.focus?.();
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center transition-[padding] duration-200"
          style={{ paddingBottom: keyboard }}
        >
          <motion.div
            className="absolute inset-0 bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="glass-sheet relative w-full max-w-[430px] overflow-y-auto rounded-t-sheet px-5 pt-3 !outline-none"
            style={{
              // With the keyboard up, the sheet fills what is left above it and no more.
              maxHeight: keyboard > 0 ? `calc(100dvh - ${keyboard}px - env(safe-area-inset-top) - 8px)` : "88dvh",
              paddingBottom: keyboard > 0 ? 16 : "calc(env(safe-area-inset-bottom) + 20px)",
            }}
            initial={{ y: "100%", opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 40 }}
            // Only the top of the sheet drags, so the rest still scrolls.
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.85 }}
            dragTransition={{ bounceStiffness: 420, bounceDamping: 40 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 550) onClose();
            }}
          >
            <div
              className="-mx-5 -mt-3 cursor-grab touch-none select-none px-5 pt-3 active:cursor-grabbing"
              onPointerDown={(e) => {
                if (!(e.target as HTMLElement).closest("button")) drag.start(e);
              }}
            >
              <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-line-strong" aria-hidden="true" />
              <div className="flex items-center justify-between gap-3 pb-4">
                <h2 id={titleId} className="text-title2 font-semibold tracking-tight">
                  {title}
                </h2>
                <IconButton label="Close" onClick={onClose}>
                  <X className="size-5" aria-hidden="true" />
                </IconButton>
              </div>
            </div>
            {children}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
