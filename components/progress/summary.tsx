"use client";

import Link from "next/link";
import { BadgesMark } from "@/components/milestones/BadgeMark";
import { FlameMark } from "@/components/ui/FlameMark";

/** The streak and the badges, side by side. The flame opens the streak, the badges open Milestones. */
export function StreakBadges({ streak, earned }: { streak: number; earned: number | null }) {
  const tile = "pane pressable flex flex-col items-center gap-2 !rounded-[26px] !py-5 text-center";
  return (
    <div className="grid grid-cols-2 gap-3">
      <Link href="/streak?from=progress" className={tile} aria-label={`${streak} day streak. Open your streak`}>
        <FlameMark size={64} lit={streak > 0} className="text-ink-3" />
        <span className="num text-[1.75rem] leading-7" aria-hidden="true">
          {streak}
        </span>
        <span className="text-callout font-semibold text-ink-2" aria-hidden="true">
          Day streak
        </span>
      </Link>
      <Link
        href="/milestones"
        className={tile}
        aria-label={`${earned === null ? "Badges" : `${earned} badges earned`}. Open Milestones`}
      >
        <BadgesMark size={64} />
        <span className="num text-[1.75rem] leading-7" aria-hidden="true">
          {earned ?? "–"}
        </span>
        <span className="text-callout font-semibold text-ink-2" aria-hidden="true">
          Badges earned
        </span>
      </Link>
    </div>
  );
}
