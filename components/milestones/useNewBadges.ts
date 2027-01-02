"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Badge } from "@/lib/badges";
import { newlyEarned, parseSeenBadges, rawSeenBadges, subscribeSeenBadges, writeSeenBadges } from "@/lib/newBadges";
import { useStore } from "@/lib/store";
import { useMilestones } from "./useMilestones";

/** Long enough for what was just logged to have reached the server before it is counted. */
const SETTLE_MS = 1500;
/** Pages where a badge is earned by something the phone's own data doesn't show. */
const QUIET_EARNERS = ["/coach", "/social"];

/**
 * The badges earned since this phone last looked, oldest first. Watches the whole app: it
 * counts once the app is up, and again a moment after anything is logged.
 */
export function useNewBadges(ready: boolean): { badge: Badge | null; more: number; dismiss: () => void; dismissAll: () => void } {
  const { data, streak, example } = useStore();
  const pathname = usePathname();
  const userId = data?.userId;

  // Leaving the coach or a group counts as "something may have happened" too.
  const [left, setLeft] = useState(0);
  const last = useRef(pathname);
  useEffect(() => {
    const from = last.current;
    last.current = pathname;
    if (from !== pathname && QUIET_EARNERS.some((p) => from.startsWith(p))) setLeft((n) => n + 1);
  }, [pathname]);

  const finished = data?.sessions.filter((s) => s.completed_at).length ?? 0;
  const logged = `${finished}|${data?.proteinLogs.length ?? 0}|${data?.bodyWeights.length ?? 0}|${streak}|${left}`;
  const [recount, setRecount] = useState(logged);
  useEffect(() => {
    const timer = setTimeout(() => setRecount(logged), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [logged]);

  const { badges } = useMilestones(undefined, { recount, wait: !ready });

  const raw = useSyncExternalStore(
    subscribeSeenBadges,
    () => rawSeenBadges(userId),
    () => null,
  );
  const seen = useMemo(() => parseSeenBadges(raw), [raw]);
  // The tutorial's example history earns example badges, which are nobody's.
  const mine = userId && example === null ? badges : null;
  const queue = useMemo(() => (mine ? newlyEarned(mine, seen) : []), [mine, seen]);

  // The first look on this phone: everything earned so far is taken as already celebrated.
  useEffect(() => {
    if (userId && mine && seen === null) writeSeenBadges(userId, mine.filter((b) => b.earned).map((b) => b.id));
  }, [userId, mine, seen]);

  // A badge is marked as celebrated when it is closed, so one cut short by closing the app comes back.
  const celebrated = useCallback(
    (done: Badge[]) => {
      if (userId && done.length > 0) writeSeenBadges(userId, [...(seen ?? []), ...done.map((b) => b.id)]);
    },
    [userId, seen],
  );
  const dismiss = useCallback(() => celebrated(queue.slice(0, 1)), [celebrated, queue]);
  const dismissAll = useCallback(() => celebrated(queue), [celebrated, queue]);

  return { badge: queue[0] ?? null, more: Math.max(queue.length - 1, 0), dismiss, dismissAll };
}
