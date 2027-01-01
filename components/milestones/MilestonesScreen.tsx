"use client";

import { Award, Share } from "lucide-react";
import { IconButton } from "@/components/ui/Button";
import { FlameMark } from "@/components/ui/FlameMark";
import { ErrorState, Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { BadgeMark, Hex } from "./BadgeMark";
import { useMilestones } from "./useMilestones";

/** Milestones: the streak, the longest it has been, and every badge, earned or not. */
export function MilestonesScreen() {
  const { status, data, streak, reload, toast } = useStore();
  const { badges, earned, longest, failed, retry } = useMilestones();

  if (status === "error") {
    return (
      <Screen tabbed={false}>
        <SubHeader title="Milestones" backHref="/progress" />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }

  const total = badges?.length ?? 0;
  const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

  async function share() {
    const text = `${days(streak)} in a row on RepHold${earned > 0 ? `, ${earned} badge${earned === 1 ? "" : "s"} earned` : ""}.`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast({ title: "Copied" });
      }
    } catch {
      // Closing the share sheet is not a failure.
    }
  }

  return (
    <Screen tabbed={false}>
      <SubHeader
        title="Milestones"
        backHref="/progress"
        trailing={
          <IconButton label="Share your streak" onClick={() => void share()}>
            <Share className="size-5" strokeWidth={1.8} aria-hidden="true" />
          </IconButton>
        }
      />

      <div className="grid grid-cols-2 gap-3 pb-1 pt-2 text-center">
        <div className="flex flex-col items-center gap-2" aria-label={`${days(streak)} streak`}>
          <FlameMark size={96} lit={streak > 0} className={streak > 0 ? undefined : "text-ink-3"} />
          <p className="num text-[2rem] leading-8" aria-hidden="true">
            {streak}
          </p>
          <p className="text-callout font-semibold text-ink-2" aria-hidden="true">
            Day streak
          </p>
        </div>
        <div className="flex flex-col items-center gap-2" aria-label={`${earned} badges earned`}>
          <Hex size={96} color="linear-gradient(160deg, #3b4152, #181b24)" className="text-habit">
            <Award className="size-10" strokeWidth={1.8} />
          </Hex>
          <p className="num text-[2rem] leading-8" aria-hidden="true">
            {badges ? earned : "–"}
          </p>
          <p className="text-callout font-semibold text-ink-2" aria-hidden="true">
            Badges earned
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="pane flex items-center gap-3 !p-3.5">
          <FlameMark size={24} lit={longest > 0} className="shrink-0 text-ink-3" />
          <p className="min-w-0">
            <span className="block text-body font-bold leading-5">{days(longest)}</span>
            <span className="block text-caption text-ink-2">longest streak</span>
          </p>
        </div>
        <div className="pane !p-3.5">
          <p className="text-body font-bold leading-5">{badges ? `${earned} / ${total} badges` : "Badges"}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.12]">
            <div className="h-full rounded-full bg-habit" style={{ width: `${total ? (earned / total) * 100 : 0}%` }} />
          </div>
        </div>
      </div>

      {failed ? (
        <ErrorState title="Couldn't count your badges" onRetry={retry} />
      ) : !badges || status === "loading" || !data ? (
        <div role="status" aria-label="Loading your badges" className="grid grid-cols-3 gap-x-2 gap-y-5 pt-3">
          {Array.from({ length: 9 }, (_, i) => (
            <Skeleton key={i} className="mx-auto size-[68px] !rounded-full" />
          ))}
        </div>
      ) : (
        <ul className="grid grid-cols-3 gap-x-2 gap-y-5 pt-3">
          {badges.map((b, i) => (
            <li
              key={b.id}
              className="fade-in flex flex-col items-center gap-1.5 text-center"
              style={{ animationDelay: `${i * 30}ms` }}
              aria-label={`${b.name}, ${b.need}: ${b.earned ? "earned" : "not earned yet"}`}
            >
              <BadgeMark kind={b.kind} earned={b.earned} />
              <span className={cn("text-callout font-semibold leading-4", b.earned ? "text-ink" : "text-ink-2")} aria-hidden="true">
                {b.name}
              </span>
              <span className={cn("text-xs leading-4", b.earned ? "text-ink-2" : "text-ink-3")} aria-hidden="true">
                {b.need}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
