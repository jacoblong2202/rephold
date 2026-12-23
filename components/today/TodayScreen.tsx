"use client";

import { CircleUserRound, Flame } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ErrorState, PageHeader, Screen, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { toISO } from "@/lib/dates";
import { freezeOffer } from "@/lib/day";
import type { Row } from "@/lib/database.types";
import { useStore } from "@/lib/store";
import { TodayWeight } from "@/components/weight/TodayWeight";
import { DayHero } from "./DayHero";
import { FreezeOffer, HabitsEmpty, HabitTiles, NutritionCard, SessionCard } from "./cards";

const FREEZE_DISMISSED_KEY = "rephold:freeze-dismissed";

export function TodayScreen() {
  const { status, data, day, days, streak, today, reload, applyFreeze } = useStore();
  const [dismissed, setDismissed] = useState<string | null>(() => {
    try {
      return typeof window === "undefined" ? null : localStorage.getItem(FREEZE_DISMISSED_KEY);
    } catch {
      return null; // Private mode: the offer simply shows again next visit.
    }
  });

  if (status === "error") {
    return (
      <Screen>
        <PageHeader title="Today" trailing={<YouButton profile={data?.profile} />} />
        <ErrorState title="Couldn't load your day" onRetry={reload} />
      </Screen>
    );
  }

  if (status === "loading" || !data || !day || !today) return <TodaySkeleton />;

  // A missed day or two offers the week's freezes. It never shows a failure state.
  const offer = freezeOffer(days, today);

  return (
    <>
      <Screen>
        <PageHeader
          title="Today"
          trailing={
            <>
              {/* On day one there is no streak to show yet, and a nought says nothing. */}
              {day.firstDay && streak === 0 ? null : <Streak days={streak} />}
              <YouButton profile={data.profile} />
            </>
          }
        />

        <DayHero
          day={day}
          days={days}
          today={today}
          since={toISO(new Date(data.profile.created_at))}
        />

        {offer && dismissed !== today ? (
          <FreezeOffer
            dates={offer.dates}
            streak={offer.streak}
            onUse={() => void applyFreeze(offer.dates)}
            onDismiss={() => {
              setDismissed(today);
              try {
                localStorage.setItem(FREEZE_DISMISSED_KEY, today);
              } catch {}
            }}
          />
        ) : null}

        {/* Food and habits come first: they are what gets used many times a day. */}
        <NutritionCard day={day} profile={data.profile} />

        {/* Only when there are none at all: a day with nothing due is not an empty list. */}
        {data.habits.length === 0 ? <HabitsEmpty /> : null}
        {day.activeHabits.length > 0 ? (
          <HabitTiles
            habits={day.activeHabits}
            ticked={day.tickedHabitIds}
            amounts={day.amounts}
            done={day.habitsDone}
          />
        ) : null}

        <div className="grid grid-cols-2 gap-3 pt-2.5" data-tour="workout">
          <SessionCard day={day} hasWorkouts={data.workouts.length > 0} />
          <TodayWeight />
        </div>
      </Screen>
    </>
  );
}

function TodaySkeleton() {
  return (
    <Screen>
      <div className="flex h-11 items-center pb-2 pt-2" role="status" aria-label="Loading your day">
        <Skeleton className="h-9 w-28" />
      </div>
      <Skeleton className="mt-2.5 h-[82px] w-full" />
      <Skeleton className="h-[330px] w-full !rounded-hero" />
      <div className="grid grid-cols-4 justify-items-center gap-3 pt-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="size-[62px] !rounded-full" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 pt-8">
        <Skeleton className="h-[88px] w-full !rounded-card" />
        <Skeleton className="h-[88px] w-full !rounded-card" />
      </div>
    </Screen>
  );
}

/** The streak beside the title: a flame and the number of days. A new number gives the flame a small kick. */
function Streak({ days }: { days: number }) {
  return (
    <p className="flex items-center gap-1.5 text-[#b4b6bd]" aria-label={`${days} day streak`}>
      <Flame
        key={days}
        className={cn("pop-in size-[19px]", days > 0 && "fill-streak/25 text-streak")}
        strokeWidth={1.9}
        aria-hidden="true"
      />
      <span className={cn("num text-[1.25rem] leading-6", days > 0 && "text-ink")} aria-hidden="true">
        <span key={days} className="step-in">
          {days}
        </span>
      </span>
    </p>
  );
}

/** The way to You, where progress, the profile and settings live: the person's photo, their initial, or an icon. */
function YouButton({ profile }: { profile: Row<"profiles"> | undefined }) {
  const initial = profile?.display_name?.trim().charAt(0).toUpperCase();
  return (
    <Link
      href="/progress"
      aria-label="You: your progress, profile and settings"
      className="pressable grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[#2a2b31] text-body font-semibold text-ink"
    >
      {profile?.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element -- a tiny data URL made on the device
        <img src={profile.avatar} alt="" className="size-full object-cover" />
      ) : initial ? (
        <span aria-hidden="true">{initial}</span>
      ) : (
        <CircleUserRound className="size-[22px]" aria-hidden="true" />
      )}
    </Link>
  );
}
