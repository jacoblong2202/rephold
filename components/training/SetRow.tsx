"use client";

import { animate, motion, useDragControls, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { Trash2 } from "@/components/ui/icons";
import { useEffect, useRef, type ReactNode } from "react";
import { GrowRow } from "@/components/ui/motion";
import { cn } from "@/lib/cn";
import { haptic } from "@/lib/haptics";

/** How far a set slides to show Remove, and the spring it settles with. */
const REMOVE_WIDTH = 84;
/** Slid this far, or flicked this fast, the set is removed without a second tap. */
const REMOVE_AT = 170;
const REMOVE_FLICK = 900;
const SETTLE = { type: "spring", stiffness: 520, damping: 44 } as const;

/**
 * One set in a live workout. A long swipe left removes it; a short one shows Remove, the way a
 * habit does, and a tap on the row, or sliding back, puts Remove away.
 */
export function SetRow({
  label,
  shown,
  onShown,
  onRemove,
  className,
  children,
}: {
  label: string;
  shown: boolean;
  onShown: (shown: boolean) => void;
  onRemove: () => void;
  className?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const drag = useDragControls();
  const x = useMotionValue(0);
  // The red follows the row out, however far it is pulled.
  const buttonX = useTransform(x, (v) => Math.max(v + REMOVE_WIDTH, 0));
  const buttonWidth = useTransform(x, (v) => Math.max(76, -v - 8));
  // Set while a finger is sliding the row, so lifting it isn't read as a tap on what is under it.
  const sliding = useRef(false);

  useEffect(() => {
    const run = animate(x, shown ? -REMOVE_WIDTH : 0, reduced ? { duration: 0 } : SETTLE);
    return () => run.stop();
  }, [shown, reduced, x]);

  return (
    <GrowRow>
      {/* Clipped, not hidden: a hidden box can still be scrolled sideways to the button parked off its edge. */}
      <div className="relative overflow-clip rounded-[14px]">
        <motion.div
          className={cn("rounded-[14px] p-1 transition-colors duration-300", className)}
          style={{ x, touchAction: "pan-y" }}
          drag="x"
          // A set is nearly all fields and buttons, and a drag won't begin on a field by itself.
          // Starting it by hand lets the slide begin wherever the thumb lands.
          dragControls={drag}
          dragListener={false}
          onPointerDown={(e) => drag.start(e)}
          dragDirectionLock
          dragMomentum={false}
          dragConstraints={{ left: -REMOVE_WIDTH, right: 0 }}
          dragElastic={{ left: 0.75, right: 0 }}
          onDragStart={() => {
            sliding.current = true;
            // A field being typed in would otherwise keep the keyboard up over the row.
            if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          }}
          onDragEnd={(_, info) => {
            if (x.get() < -REMOVE_AT || info.velocity.x < -REMOVE_FLICK) {
              haptic("warning");
              onRemove();
              animate(x, 0, { duration: 0 });
              setTimeout(() => {
                sliding.current = false;
              }, 0);
              return;
            }
            // A flick decides it; otherwise whichever side of halfway it was let go.
            const next = info.velocity.x < -250 ? true : info.velocity.x > 250 ? false : x.get() < -REMOVE_WIDTH / 2;
            if (next !== shown) haptic("selection");
            animate(x, next ? -REMOVE_WIDTH : 0, reduced ? { duration: 0 } : SETTLE);
            onShown(next);
            setTimeout(() => {
              sliding.current = false;
            }, 0);
          }}
          onClickCapture={(e) => {
            if (!sliding.current && !shown) return;
            e.preventDefault();
            e.stopPropagation();
            if (!sliding.current) onShown(false);
          }}
        >
          {children}
        </motion.div>
        <motion.button
          type="button"
          style={{ x: buttonX, width: buttonWidth }}
          onClick={() => {
            haptic("warning");
            onRemove();
          }}
          tabIndex={shown ? 0 : -1}
          aria-hidden={!shown}
          aria-label={`Remove ${label}`}
          className="pressable absolute inset-y-0 right-0 flex flex-col items-center justify-center gap-0.5 rounded-[14px] bg-danger text-[0.6875rem] font-semibold text-on-hue"
        >
          <Trash2 className="size-[18px]" aria-hidden="true" />
          Remove
        </motion.button>
      </div>
    </GrowRow>
  );
}
