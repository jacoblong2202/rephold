"use client";

import { AnimatePresence, motion, useDragControls } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "./Button";
import { holdPage } from "@/lib/scrollLock";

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

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const letGo = holdPage();
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      letGo();
      if (previous?.isConnected) previous.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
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
            className="glass-sheet relative max-h-[88dvh] w-full max-w-[430px] overflow-y-auto rounded-t-sheet px-5 pt-3 !outline-none"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}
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
