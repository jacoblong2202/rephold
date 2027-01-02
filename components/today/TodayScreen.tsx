"use client";

import { Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { FoodEntrySheet } from "@/components/diet/FoodEntrySheet";
import { RunCard, RunningTiles, WeekRuns } from "@/components/running/home";
import { FlameMark } from "@/components/ui/FlameMark";
import { ErrorState, Screen, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { toISO } from "@/lib/dates";
import { freezeOffer } from "@/lib/day";
import { useStore } from "@/lib/store";
import { TOUR_STOP } from "@/lib/tour";
import { PAGER, PAGER_PAGE, usePager } from "@/lib/usePager";
import { DayHero } from "./DayHero";
import { FreezeOffer } from "./cards";
import { CaloriesCard, ListHead, LoggedToday, MacroCards, TrainingTiles, WeekWorkouts, WorkoutCard } from "./home";

const FREEZE_DISMISSED_KEY = "rephold:freeze-dismissed";
/** The three sets of cards under the week: food first, then training, then running. */
const PAGES = ["Food", "Training", "Running"] as const;
/** The tutorial's stops that sit on the second set. */
const ON_SECOND = new Set(["workout"]);

/**
 * Home: the week, then one big number with three small cards under it. Swiping the cards
 * changes the subject from food to training, and the list below follows.
 */
export function TodayScreen() {
  const { status, data, day, days, streak, today, unit, reload, applyFreeze } = useStore();
  const [dismissed, setDismissed] = useState<string | null>(() => {
    try {
      return typeof window === "undefined" ? null : localStorage.getItem(FREEZE_DISMISSED_KEY);
    } catch {
      return null; // Private mode: the offer simply shows again next visit.
    }
  });
  const [foodId, setFoodId] = useState<string | null>(null);
  const { ref: pager, at, settled: page, show, bind } = usePager();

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
          aria-label="Today's cards. Swipe for training and running"
          {...bind}
          className={cn(PAGER, "-mx-4")}
        >
          <div className={cn(PAGER_PAGE, "space-y-3 px-4 py-1")} data-tour="food">
            <CaloriesCard day={day} goal={data.profile.calorie_target} />
            <MacroCards day={day} profile={data.profile} />
          </div>
          <div className={cn(PAGER_PAGE, "space-y-3 px-4 py-1")}>
            <WorkoutCard day={day} hasWorkouts={data.workouts.length > 0} />
            <TrainingTiles
              today={today}
              streak={streak}
              workouts={data.workouts}
              moves={data.moves}
              sessions={data.sessions}
              weights={data.bodyWeights}
              goalKg={data.profile.goal_weight_kg === null ? null : Number(data.profile.goal_weight_kg)}
              unit={unit}
            />
          </div>
          <div className={cn(PAGER_PAGE, "space-y-3 px-4 py-1")}>
            <RunCard today={today} runs={data.runs} plans={data.runPlans} />
            <RunningTiles
              today={today}
              runs={data.runs}
              plans={data.runPlans}
              goalKm={data.profile.run_goal_km === null ? null : Number(data.profile.run_goal_km)}
            />
          </div>
        </div>

        <div className="flex justify-center" role="tablist" aria-label="Which cards are showing">
          {PAGES.map((name, i) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={at === i}
              aria-label={name}
              onClick={() => show(i)}
              className="grid h-6 w-5 place-items-center"
            >
              <span className={cn("size-[7px] rounded-full transition-colors", at === i ? "bg-ink" : "bg-white/25")} />
            </button>
          ))}
        </div>

        {/*
          The list follows the cards as they move, not once they stop. All three are kept ready
          and share one place. Mid-swipe the one being left stays in the layout, unseen, so the
          page only ever grows under a moving finger: a page that shrinks there drops the swipe.
        */}
        <div className="grid">
          {[
            <>
              <ListHead title="Logged today" href="/diet" link="Diet" />
              <LoggedToday logs={eaten} onOpen={setFoodId} />
            </>,
            <>
              <ListHead title="This week" href="/training" link="Training" />
              <WeekWorkouts today={today} workouts={data.workouts} moves={data.moves} sessions={data.sessions} />
            </>,
            <>
              <ListHead title="Runs this week" href="/running" link="Running" />
              <WeekRuns today={today} runs={data.runs} plans={data.runPlans} />
            </>,
          ].map((list, i) => (
            <div
              key={PAGES[i]}
              className={cn(
                "col-start-1 row-start-1 min-w-0 space-y-3",
                i === at ? "" : i === page ? "invisible" : "hidden",
              )}
            >
              {list}
            </div>
          ))}
        </div>
      </Screen>
      <FoodEntrySheet id={foodId} onClose={() => setFoodId(null)} />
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
        <Link href="/coach" aria-label="Coach" className="round pressable grid size-10 place-items-center rounded-full">
          <Sparkles className="size-[18px] text-ink-2" aria-hidden="true" />
        </Link>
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
