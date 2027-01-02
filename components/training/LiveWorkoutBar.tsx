"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Trash2 } from "@/components/ui/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { haptic } from "@/lib/haptics";
import { formatRest } from "@/lib/plan";
import { formatClock, sessionSeconds } from "@/lib/session";
import { localSession } from "@/lib/sessionCache";
import { useStore } from "@/lib/store";
import { useNow } from "./useNow";
import { readRest } from "./useRestTimer";

/**
 * The workout under way, on every page but its own. Leaving a session doesn't end it, so
 * this says it is still running and how long for; it opens it again, or discards it.
 * It sits just above the tab bar, or a page's own action bar.
 */
export function LiveWorkoutBar() {
  const pathname = usePathname();
  const { data, example, discardSession, toast } = useStore();
  const [confirming, setConfirming] = useState(false);

  // The tutorial's example sessions are not real, so none of them is "live".
  const live = example
    ? undefined
    : data?.sessions.filter((s) => !s.completed_at).sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
  const shown = Boolean(live) && pathname !== "/onboarding" && !pathname.startsWith("/training/session");
  const now = useNow(shown);

  // Sets ticked so far, from the copy the session screen keeps on this phone. It only
  // changes on that screen, so reading it on arrival at each page is enough.
  const sets = useMemo(
    () => (live && pathname ? (localSession(live.id, live)?.logs.length ?? 0) : 0),
    [live, pathname],
  );

  const rest = shown && live ? readRest(live.id) : null;
  const resting = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;
  // The session screen buzzes when a rest ends. Away from it, this does.
  const wasResting = useRef(false);
  useEffect(() => {
    if (wasResting.current && resting === 0 && shown) haptic("success");
    wasResting.current = resting > 0;
  }, [resting, shown]);

  // Pages and toasts leave room for the bar while it shows.
  useEffect(() => {
    if (!shown) return;
    document.documentElement.dataset.live = "";
    return () => {
      delete document.documentElement.dataset.live;
    };
  }, [shown]);

  const seconds = live ? sessionSeconds(live.started_at, now) : null;
  const detail = [
    resting > 0 ? `Rest ${formatRest(resting)}` : seconds === null ? "Still open" : formatClock(seconds),
    `${sets} ${sets === 1 ? "set" : "sets"}`,
  ].join(" · ");
  const href = live ? `/training/session?id=${live.id}` : "/training";

  return (
    <>
      <AnimatePresence>
        {shown && live ? (
          <motion.div
            key="live"
            className="live-bar pointer-events-none fixed inset-x-0 z-40 mx-auto w-full max-w-[430px] px-4"
            initial={{ y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 28, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 38 }}
          >
            <div className="glass pointer-events-auto flex items-center gap-1.5 rounded-full p-1.5">
              <Link
                href={href}
                onClick={() => haptic("light")}
                aria-label={`Open ${live.workout_name}. In progress, ${detail}.`}
                className="pressable flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-full pl-3.5 pr-1"
              >
                <span className="relative grid size-2.5 shrink-0 place-items-center" aria-hidden="true">
                  <span className="live-dot absolute inset-0 rounded-full bg-train" />
                  <span className="size-2.5 rounded-full bg-train" />
                </span>
                <span className="min-w-0 flex-1" aria-hidden="true">
                  <span className="block truncate text-callout font-semibold leading-tight">{live.workout_name}</span>
                  <span className="num block truncate text-caption font-semibold tabular-nums text-ink-2">
                    {detail}
                  </span>
                </span>
                <span
                  className="grid min-h-9 shrink-0 place-items-center rounded-full bg-fill-strong px-3.5 text-callout font-semibold"
                  aria-hidden="true"
                >
                  Open
                </span>
              </Link>
              <IconButton
                label={`Discard ${live.workout_name}`}
                onClick={() => {
                  haptic("light");
                  setConfirming(true);
                }}
                className="border-transparent bg-transparent text-ink-2"
              >
                <Trash2 className="size-[18px]" aria-hidden="true" />
              </IconButton>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <Sheet open={confirming && Boolean(live)} onClose={() => setConfirming(false)} title="Discard this workout?">
        {live ? (
          <div className="space-y-4">
            <p className="text-callout text-ink-2">
              {live.workout_name} is still going.{" "}
              {sets > 0
                ? `Discarding it removes the ${sets === 1 ? "set" : `${sets} sets`} logged in it.`
                : "Nothing is logged in it yet."}
            </p>
            <div className="flex flex-col gap-2">
              <Button
                variant="danger"
                onClick={async () => {
                  setConfirming(false);
                  haptic("warning");
                  const name = live.workout_name;
                  if (await discardSession(live.id)) toast({ title: `${name} discarded` });
                }}
              >
                Discard workout
              </Button>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                Keep it going
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
