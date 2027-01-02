"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Camera, Dumbbell, Footprints, Keyboard, Plus, Scale, Sparkles, type IconProps } from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { useFoodLogger } from "@/components/diet/FoodLogger";
import { Spinner } from "@/components/ui/Button";
import { haptic } from "@/lib/haptics";
import { holdPage } from "@/lib/scrollLock";
import { plannedRunsFor, planName } from "@/lib/run";
import { useTracker } from "@/lib/runTracker";
import { useStore } from "@/lib/store";

/**
 * What the plus button opens: the things a person logs, each one tap from here, and the coach.
 * The cards spring out of the button over a dimmed page, each in its own colour, and the
 * button turns into the cross that puts them away. Food leads, because it is logged most
 * often, and is logged over the page that is showing.
 */
export function PlusSheet({
  open,
  onClose,
  onWeight,
}: {
  open: boolean;
  onClose: () => void;
  /** Weight has its own sheet, opened once this one has gone. */
  onWeight: () => void;
}) {
  const router = useRouter();
  const { data, day, today, example, startSession } = useStore();
  const { run: liveRun } = useTracker();
  const plannedRun = data && today && !data.runs.some((r) => r.date === today) ? plannedRunsFor(data.runPlans, today)[0] : undefined;
  const food = useFoodLogger();
  const [starting, setStarting] = useState(false);
  const reduced = useReducedMotion();
  const cards = useRef<HTMLDivElement>(null);
  // The latest onClose, so the effect below runs once per opening and not on every redraw.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    const letGo = holdPage();
    cards.current?.querySelector("button")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      letGo();
      if (previous?.isConnected) previous.focus?.({ preventScroll: true });
    };
  }, [open]);

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  const live = example
    ? undefined
    : data?.sessions.filter((s) => !s.completed_at).sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
  const planned = day && !day.restDay && !day.trained ? day.scheduled[0] : undefined;

  async function workout() {
    haptic("medium");
    if (live) return go(`/training/session?id=${live.id}`);
    if (!planned) return go(data?.workouts.length ? "/training" : "/training/workout");
    setStarting(true);
    const id = await startSession(planned);
    setStarting(false);
    if (id) go(`/training/session?id=${id}`);
  }

  const spring = reduced ? { duration: 0.15 } : { type: "spring" as const, stiffness: 520, damping: 36, mass: 0.8 };

  return (
    <AnimatePresence>
      {open ? (
        <div role="dialog" aria-modal="true" aria-label="Log" className="fixed inset-0 z-50">
          <motion.button
            type="button"
            aria-label="Close"
            tabIndex={-1}
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 touch-none bg-black/70 backdrop-blur-[3px]"
          />
          {/* The cards grow out of the plus button, which sits under their bottom right corner. */}
          <motion.div
            ref={cards}
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.35 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.35 }}
            transition={spring}
            style={{ bottom: "calc(var(--float-bottom) + 74px)", transformOrigin: "calc(100% - 45px) calc(100% + 40px)" }}
            className="pointer-events-none absolute inset-x-0 mx-auto grid w-full max-w-[430px] grid-cols-2 gap-2.5 px-4"
          >
            <Tile
              icon={Camera}
              color="var(--color-signal)"
              label="Scan food"
              note="Photo of your meal"
              onClick={() => {
                haptic("medium");
                // Asked for in this tap, so a phone with no live camera here may open its own.
                food.scan();
                onClose();
              }}
            />
            <Tile
              icon={Keyboard}
              color="#f2c14e"
              label="Type food"
              note="Describe your meal"
              onClick={() => {
                haptic("light");
                onClose();
                food.describe();
              }}
            />
            <Tile
              icon={Dumbbell}
              color="#a99af0"
              label={live ? "Continue workout" : planned ? "Start workout" : "Workout"}
              note={live ? live.workout_name : planned ? planned.name : day?.trained ? "Done today" : "Pick one to start"}
              busy={starting}
              onClick={workout}
            />
            <Tile
              icon={Footprints}
              color="var(--color-run)"
              label={liveRun ? "Continue run" : "Start run"}
              note={liveRun ? liveRun.name : plannedRun ? planName(plannedRun) : "Track it or log it"}
              onClick={() => {
                haptic("medium");
                go(plannedRun && !liveRun ? `/running/run?plan=${plannedRun.id}` : "/running/run");
              }}
            />
            <Tile
              icon={Scale}
              color="var(--color-weight)"
              label="Weight"
              note="Log a weigh-in"
              onClick={() => {
                haptic("light");
                onClose();
                onWeight();
              }}
            />
            <Tile
              icon={Sparkles}
              color="var(--color-habit)"
              label="AI coach"
              note="Ask about your progress"
              onClick={() => {
                haptic("light");
                go("/coach");
              }}
            />
          </motion.div>
          {/* Sits exactly over the plus button, and turns it into the way out. */}
          <div
            className="pointer-events-none absolute inset-x-0 mx-auto flex h-[60px] w-full max-w-[430px] items-center justify-end px-4"
            style={{ bottom: "var(--float-bottom)" }}
          >
            <button
              type="button"
              aria-label="Close"
              onClick={() => {
                haptic("light");
                onClose();
              }}
              className="pressable pointer-events-auto grid size-[58px] place-items-center rounded-full bg-cta text-on-cta shadow-[0_16px_40px_rgb(0_0_0/0.45)]"
            >
              <motion.span
                initial={{ rotate: 0 }}
                animate={{ rotate: 45 }}
                exit={{ rotate: 0 }}
                transition={spring}
                className="grid place-items-center"
              >
                <Plus className="size-[26px]" strokeWidth={2.2} aria-hidden="true" />
              </motion.span>
            </button>
          </div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

/** One thing to log: its own colour on the icon, so the six are told apart at a glance. */
function Tile({
  icon: Icon,
  color,
  label,
  note,
  busy,
  onClick,
}: {
  icon: ComponentType<IconProps>;
  color: string;
  label: string;
  note: string;
  busy?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="pressable pointer-events-auto flex min-h-[112px] min-w-0 flex-col items-center justify-center gap-2.5 rounded-[24px] border border-line-strong bg-raised-2 px-3 py-4 text-center shadow-[0_18px_44px_rgb(0_0_0/0.55)]"
    >
      <span
        className="grid size-11 place-items-center rounded-full"
        style={{ color, background: `color-mix(in oklab, ${color} 18%, transparent)` }}
        aria-hidden="true"
      >
        {busy ? <Spinner /> : <Icon className="size-[22px]" strokeWidth={2} />}
      </span>
      <span className="block w-full min-w-0">
        <span className="block truncate text-callout font-semibold">{label}</span>
        <span className="block truncate text-caption text-ink-2">{note}</span>
      </span>
    </button>
  );
}
