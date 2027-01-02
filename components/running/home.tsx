"use client";

import { Check, Footprints, Play } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { HALF_CTA, HALF_DONE, HalfCard } from "@/components/today/home";
import { haptic } from "@/lib/haptics";
import { formatKm, formatPace, formatRunTime, paceOf, plannedRunsFor, planName, type Run, type RunPlan } from "@/lib/run";
import { movedMs, useTracker } from "@/lib/runTracker";

/** Home's running card: the run under way, today's run once done, the one planned, or an open invitation. */
export function RunCard({ today, runs, plans }: { today: string; runs: Run[]; plans: RunPlan[] }) {
  const { run: live } = useTracker();
  const done = runs.filter((r) => r.date === today).at(-1);
  const planned = plannedRunsFor(plans, today)[0];

  const card = (href: string, aria: string, title: string, note: string, control: ReactNode) => (
    <HalfCard hue="run" icon={Footprints} href={href} aria={aria} eyebrow="Run" title={title} note={note}>
      {control}
    </HalfCard>
  );
  const start = (href: string, label: string, word: string) => (
    <Link href={href} onClick={() => haptic("medium")} aria-label={label} className={HALF_CTA}>
      <Play className="size-4 fill-current" aria-hidden="true" />
      {word}
    </Link>
  );

  if (live) {
    return card(
      "/running/run",
      `${live.name}, under way. Open it`,
      `${formatKm(live.distanceM)} km`,
      `${live.status === "running" ? "Running now" : "Paused"} · ${formatRunTime(Math.floor(movedMs(live) / 1000))}`,
      start("/running/run", `Open ${live.name}`, "Open"),
    );
  }
  if (done) {
    return card(
      `/running/summary?id=${done.id}`,
      `${formatKm(done.distance_m)} kilometres run today. View it`,
      `${formatKm(done.distance_m)} km`,
      `${formatRunTime(done.duration_s)} · ${formatPace(paceOf(done.distance_m, done.duration_s))} /km`,
      <span className={HALF_DONE} aria-hidden="true">
        <Check className="size-4" strokeWidth={2.8} />
        Done
      </span>,
    );
  }
  if (planned) {
    return card(
      "/running",
      `${planName(planned)}, planned for today. Open Running`,
      planName(planned),
      "Planned for today",
      start(`/running/run?plan=${planned.id}`, `Start ${planName(planned)}`, "Start"),
    );
  }
  return card(
    "/running",
    "No run planned today. Open Running",
    "Go for a run",
    plans.length > 0 ? "Nothing planned today" : "Any distance counts",
    start("/running/run", "Start a run", "Start"),
  );
}
