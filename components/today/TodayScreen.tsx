"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { FlameMark } from "@/components/ui/FlameMark";
import { ErrorState, Screen, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { toISO } from "@/lib/dates";
import { freezeOffer } from "@/lib/day";
import { useStore } from "@/lib/store";
import { TOUR_STOP } from "@/lib/tour";
import { DayHero } from "./DayHero";
import { FreezeOffer, HabitsEmpty, HabitTiles } from "./cards";
import { CaloriesCard, ListHead, LoggedToday, MacroCards, TrainingTiles, WorkoutCard } from "./home";

const FREEZE_DISMISSED_KEY = "rephold:freeze-dismissed";
/** The two sets of cards under the week: food first, then training and habits. */
const PAGES = ["Food", "Training and habits"] as const;
/** The tutorial's stops that sit on the second set. */
const ON_SECOND = new Set(["workout", "habits"]);

/**
 * Home: the week, then one big number with three small cards under it. Swiping the cards
 * changes the subject from food to training, and the list below follows.
 */
export function TodayScreen() {
  const { status, data, day, days, streak, today, reload, applyFreeze } = useStore();
  const [dismissed, setDismissed] = useState<string | null>(() => {
    try {
      return typeof window === "undefined" ? null : localStorage.getItem(FREEZE_DISMISSED_KEY);
    } catch {
      return null; // Private mode: the offer simply shows again next visit.
    }
  });
  const [page, setPage] = useState(0);
  const pager = useRef<HTMLDivElement>(null);

  const show = useCallback((next: number, smooth = true) => {
    const el = pager.current;
    setPage(next);
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: next * el.clientWidth, behavior: smooth && !calm ? "smooth" : "instant" });
  }, []);

  // The tutorial points at parts on both sets of cards, so it says which one it is about to show.
  useEffect(() => {
    const onStop = (e: Event) => show(ON_SECOND.has((e as CustomEvent<string>).detail) ? 1 : 0, false);
    window.addEventListener(TOUR_STOP, onStop);
    return () => window.removeEventListener(TOUR_STOP, onStop);
  }, [show]);

  if (status === "error") {
    return (
      <>
        <Sky />
        <Screen className={PAGE}>
          <Header streak={streak} />
          <ErrorState title="Couldn't load your day" onRetry={reload} />
        </Screen>
      </>
    );
  }

  if (status === "loading" || !data || !day || !today) return <TodaySkeleton />;

  // A missed day or two offers the week's freezes. It never shows a failure state.
  const offer = freezeOffer(days, today);
  const eaten = data.proteinLogs.filter((l) => l.date === today);

  return (
    <>
      <Sky />
      <Screen className={PAGE}>
        <Header streak={streak} />

        <DayHero day={day} days={days} today={today} since={toISO(new Date(data.profile.created_at))} data={data} />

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

        <div
          ref={pager}
          role="group"
          aria-label="Today's cards. Swipe for training and habits"
          onScroll={(e) => {
            const el = e.currentTarget;
            const at = Math.round(el.scrollLeft / Math.max(el.clientWidth, 1));
            if (at !== page) setPage(at);
          }}
          className="no-scrollbar -mx-4 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
        >
          <div className="w-full shrink-0 snap-center space-y-3 px-4 py-1" data-tour="food">
            <CaloriesCard day={day} goal={data.profile.calorie_target} />
            <MacroCards day={day} profile={data.profile} />
          </div>
          <div className="w-full shrink-0 snap-center space-y-3 px-4 py-1">
            <WorkoutCard day={day} hasWorkouts={data.workouts.length > 0} />
            <TrainingTiles
              day={day}
              today={today}
              streak={streak}
              workouts={data.workouts}
              moves={data.moves}
              sessions={data.sessions}
            />
          </div>
        </div>

        <div className="flex justify-center" role="tablist" aria-label="Which cards are showing">
          {PAGES.map((name, i) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={page === i}
              aria-label={name}
              onClick={() => show(i)}
              className="grid h-6 w-5 place-items-center"
            >
              <span className={cn("size-[7px] rounded-full transition-colors", page === i ? "bg-ink" : "bg-white/25")} />
            </button>
          ))}
        </div>

        {page === 0 ? (
          <>
            <ListHead title="Logged today" href="/diet" link="Diet" />
            <LoggedToday logs={eaten} />
          </>
        ) : (
          <>
            <ListHead title="Habits today" href="/habits" link="All habits" />
            {day.activeHabits.length > 0 ? (
              <HabitTiles habits={day.activeHabits} ticked={day.tickedHabitIds} amounts={day.amounts} done={day.habitsDone} />
            ) : data.habits.length === 0 ? (
              <HabitsEmpty />
            ) : (
              <p className="pane text-callout text-ink-2" data-tour="habits">
                Nothing due today.
              </p>
            )}
          </>
        )}
      </Screen>
    </>
  );
}

/** Home's own margins: 16px at the sides and 12px between cards. */
const PAGE = "today !px-4";

/** A warm glow in the app's orange, behind the top of the page. It stays put; the cards scroll over it. */
function Sky() {
  return <div aria-hidden="true" className="today-sky fade-in" />;
}

/** The app's name, and the streak on the way to Milestones. */
function Header({ streak, children }: { streak: number; children?: ReactNode }) {
  return (
    <header className="flex h-11 items-center justify-between gap-3">
      <h1 className="text-[1.625rem] font-bold leading-8 tracking-[-0.03em]">
        RepHold<span className="sr-only">: today</span>
      </h1>
      <div className="flex shrink-0 items-center gap-2">
        {children}
        <Link
          href="/milestones"
          aria-label={`${streak} day streak. Open Milestones`}
          className="round pressable flex h-10 items-center gap-1.5 rounded-full px-3.5"
        >
          <FlameMark size={18} lit={streak > 0} className="text-ink-2" />
          <span className="num text-[1.0625rem] leading-none">{streak}</span>
        </Link>
      </div>
    </header>
  );
}

function TodaySkeleton() {
  return (
    <>
      <Sky />
      <Screen className={PAGE}>
        <div className="flex h-11 items-center" role="status" aria-label="Loading your day">
          <Skeleton className="h-8 w-28" />
        </div>
        <Skeleton className="h-[76px] w-full" />
        <Skeleton className="h-[148px] w-full !rounded-[26px]" />
        <div className="grid grid-cols-3 gap-2">
          <Skeleton className="h-[138px] w-full !rounded-[22px]" />
          <Skeleton className="h-[138px] w-full !rounded-[22px]" />
          <Skeleton className="h-[138px] w-full !rounded-[22px]" />
        </div>
        <Skeleton className="h-[68px] w-full !rounded-[22px]" />
      </Screen>
    </>
  );
}
