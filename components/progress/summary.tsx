"use client";

import { Award } from "lucide-react";
import Link from "next/link";
import { Hex } from "@/components/milestones/BadgeMark";
import { FlameMark } from "@/components/ui/FlameMark";

/** The streak and the badges, side by side. Either one opens Milestones. */
export function StreakBadges({ streak, earned }: { streak: number; earned: number | null }) {
  const tile = "pane pressable flex flex-col items-center gap-2 !rounded-[26px] !py-5 text-center";
  return (
    <div className="grid grid-cols-2 gap-3">
      <Link href="/milestones" className={tile} aria-label={`${streak} day streak. Open Milestones`}>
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
        <Hex size={64} color="linear-gradient(160deg, #3b4152, #181b24)" className="text-habit">
          <Award className="size-7" strokeWidth={1.8} />
        </Hex>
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
