"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Pause, Play } from "@/components/ui/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useNow } from "@/components/training/useNow";
import { IconButton } from "@/components/ui/Button";
import { haptic } from "@/lib/haptics";
import { formatKm, formatRunTime } from "@/lib/run";
import { movedMs, pauseRun, resumeRun, useTracker } from "@/lib/runTracker";

/**
 * The run under way, on every page but its own: how far, how long, and a way back to it.
 * Leaving the run's screen doesn't end the run. It sits where the workout's bar sits, and
 * above that one when both are open.
 */
export function RunBar() {
  const pathname = usePathname();
  const { run } = useTracker();
  const shown = Boolean(run) && pathname !== "/onboarding" && pathname !== "/running/run";
  const running = run?.status === "running";
  const now = useNow(shown && running);

  // Pages and toasts leave room for the bar while it shows.
  useEffect(() => {
    if (!shown) return;
    document.documentElement.dataset.run = "";
    return () => {
      delete document.documentElement.dataset.run;
    };
  }, [shown]);

  const detail = run
    ? `${formatKm(run.distanceM)} km · ${formatRunTime(Math.floor(movedMs(run, now) / 1000))}${running ? "" : " · paused"}`
    : "";

  return (
    <AnimatePresence>
      {shown && run ? (
        <motion.div
          key="run"
          className="run-bar pointer-events-none fixed inset-x-0 z-40 mx-auto w-full max-w-[430px] px-4"
          initial={{ y: 28, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 28, opacity: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 38 }}
        >
          <div className="glass pointer-events-auto flex items-center gap-1.5 rounded-full p-1.5">
            <Link
              href="/running/run"
              onClick={() => haptic("light")}
              aria-label={`Open ${run.name}. ${detail}.`}
              className="pressable flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-full pl-3.5 pr-1"
            >
              <span className="relative grid size-2.5 shrink-0 place-items-center" aria-hidden="true">
                {running ? <span className="live-dot absolute inset-0 rounded-full bg-run" /> : null}
                <span className="size-2.5 rounded-full bg-run" />
              </span>
              <span className="min-w-0 flex-1" aria-hidden="true">
                <span className="block truncate text-callout font-semibold leading-tight">{run.name}</span>
                <span className="num block truncate text-caption font-semibold tabular-nums text-ink-2">{detail}</span>
              </span>
              <span className="grid min-h-9 shrink-0 place-items-center rounded-full bg-fill-strong px-3.5 text-callout font-semibold" aria-hidden="true">
                Open
              </span>
            </Link>
            <IconButton
              label={running ? "Pause the run" : "Resume the run"}
              onClick={() => {
                haptic("medium");
                if (running) pauseRun();
                else resumeRun();
              }}
              className="border-transparent bg-transparent text-ink-2"
            >
              {running ? <Pause className="size-[18px] fill-current" aria-hidden="true" /> : <Play className="size-[18px] fill-current" aria-hidden="true" />}
            </IconButton>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
