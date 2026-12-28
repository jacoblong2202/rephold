"use client";

import { CircleUserRound } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ErrorState, Screen, Skeleton } from "@/components/ui/primitives";
import { toISO } from "@/lib/dates";
import { freezeOffer } from "@/lib/day";
import type { Row } from "@/lib/database.types";
import { useStore } from "@/lib/store";
import { TodayWeight } from "@/components/weight/TodayWeight";
import { DayHero } from "./DayHero";
import { DayCard, FreezeOffer, HabitsEmpty, HabitTiles, NutritionCard, SessionCard } from "./cards";
import ridge from "./ridge.jpg";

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
      <>
        <Sky />
        <Screen className={PAGE}>
          <Header>
            <YouButton profile={data?.profile} />
          </Header>
          <ErrorState title="Couldn't load your day" onRetry={reload} />
        </Screen>
      </>
    );
  }

  if (status === "loading" || !data || !day || !today) return <TodaySkeleton />;

  // A missed day or two offers the week's freezes. It never shows a failure state.
  const offer = freezeOffer(days, today);

  return (
    <>
      <Sky />
      <Screen className={PAGE}>
        <Header>
          <YouButton profile={data.profile} />
        </Header>

        <DayHero day={day} days={days} today={today} since={toISO(new Date(data.profile.created_at))} />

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

        {/* How the day stands, and the workout it is waiting on. */}
        <div className="grid grid-cols-2 gap-3">
          <DayCard day={day} streak={streak} />
          <SessionCard day={day} hasWorkouts={data.workouts.length > 0} />
        </div>

        <NutritionCard day={day} profile={data.profile} />

        {/* The list sits beside the weight. With nothing due today the weight has the row to itself;
            the empty card shows only when there are no non-negotiables at all. */}
        <div className={data.habits.length === 0 || day.activeHabits.length > 0 ? "grid grid-cols-[1.2fr_1fr] gap-3" : undefined}>
          {data.habits.length === 0 ? <HabitsEmpty /> : null}
          {day.activeHabits.length > 0 ? (
            <HabitTiles
              habits={day.activeHabits}
              ticked={day.tickedHabitIds}
              amounts={day.amounts}
              done={day.habitsDone}
            />
          ) : null}
          <TodayWeight />
        </div>
      </Screen>
    </>
  );
}

/** Today's own margins: 16px at the sides and 12px between cards. */
const PAGE = "today !px-4";

/** The ridge at first light, behind the top of the page. It scrolls away with it. */
function Sky() {
  return <div aria-hidden="true" className="today-sky fade-in" style={{ backgroundImage: `url(${ridge.src})` }} />;
}

function Header({ children }: { children: ReactNode }) {
  return (
    <header className="flex h-11 items-center justify-between gap-3">
      <h1 className="text-[1.75rem] font-bold leading-8 tracking-[-0.03em]">Today</h1>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </header>
  );
}

function TodaySkeleton() {
  return (
    <>
      <Sky />
      <Screen className={PAGE}>
        <div className="flex h-11 items-center" role="status" aria-label="Loading your day">
          <Skeleton className="h-8 w-24" />
        </div>
        <Skeleton className="h-[52px] w-full" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-[122px] w-full !rounded-[24px]" />
          <Skeleton className="h-[122px] w-full !rounded-[24px]" />
        </div>
        <Skeleton className="h-[322px] w-full !rounded-[24px]" />
        <div className="grid grid-cols-[1.2fr_1fr] gap-3">
          <Skeleton className="h-[226px] w-full !rounded-[24px]" />
          <Skeleton className="h-[226px] w-full !rounded-[24px]" />
        </div>
      </Screen>
    </>
  );
}

/** The way to You, where progress, the profile and settings live: the person's photo, their initial, or an icon. */
function YouButton({ profile }: { profile: Row<"profiles"> | undefined }) {
  const initial = profile?.display_name?.trim().charAt(0).toUpperCase();
  return (
    <Link
      href="/progress"
      aria-label="You: your progress, profile and settings"
      className="round pressable grid size-11 shrink-0 place-items-center overflow-hidden rounded-full text-body font-semibold text-ink"
    >
      {profile?.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element -- a tiny data URL made on the device
        <img src={profile.avatar} alt="" className="size-full object-cover" />
      ) : initial ? (
        <span aria-hidden="true">{initial}</span>
      ) : (
        <CircleUserRound className="size-5" strokeWidth={1.8} aria-hidden="true" />
      )}
    </Link>
  );
}
