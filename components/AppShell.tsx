"use client";

import { AnimatePresence } from "framer-motion";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { MonthReview } from "@/components/coach/MonthReview";
import { FoodLoggerProvider } from "@/components/diet/FoodLogger";
import { ScanConsent } from "@/components/diet/ScanConsent";
import { BadgeEarned } from "@/components/milestones/BadgeEarned";
import { useNewBadges } from "@/components/milestones/useNewBadges";
import { RunBar } from "@/components/running/RunBar";
import { DayComplete } from "@/components/today/DayComplete";
import { Tour } from "@/components/Tour";
import { LiveWorkoutBar } from "@/components/training/LiveWorkoutBar";
import { TabBar } from "@/components/ui/TabBar";
import { hapticOnEveryPress } from "@/lib/haptics";
import { useLaunch } from "@/lib/launch";
import { useDayMomentHeld } from "@/lib/moments";
import { keepHistory } from "@/lib/sessionCache";
import { useStore } from "@/lib/store";
import { useTourDue } from "@/lib/tour";

const TAB_ROUTES = ["/", "/progress", "/social", "/settings"];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { status, data, example, day, streak, supabase } = useStore();
  const tourDue = useTourDue();

  const onboarded = data?.profile.onboarding_complete;
  const onOnboarding = pathname === "/onboarding";

  useEffect(() => {
    if (status !== "ready" || onboarded === undefined) return;
    if (!onboarded && !onOnboarding) router.replace("/onboarding");
    // Someone already set up can still walk the flow as a preview, which saves nothing.
    const previewing = onOnboarding && new URLSearchParams(window.location.search).has("preview");
    if (onboarded && onOnboarding && !previewing) router.replace("/");
  }, [status, onboarded, onOnboarding, router]);

  // Every press answers with a small tap, whether or not its own code asks for one.
  useEffect(() => hapticOnEveryPress(), []);

  // Each part of the app has its own coloured light behind it.
  const area = pathname.split("/")[1];
  useLayoutEffect(() => {
    document.documentElement.dataset.area = area;
  }, [area]);

  // Once the app is up, quietly keep what a gym with no signal needs: the screens
  // themselves, and last time's sets for every exercise in the plan.
  useEffect(() => {
    if (status !== "ready" || !onboarded) return;
    const timer = setTimeout(() => {
      void navigator.serviceWorker?.ready.then((sw) => sw.active?.postMessage("keep-app"));
    }, 4000);
    return () => clearTimeout(timer);
  }, [status, onboarded]);

  const exercises = [...new Set((data?.workouts ?? []).flatMap((w) => w.exercises.map((e) => e.name)))]
    .sort()
    .join("\n");
  const finishedSessions = data?.sessions.filter((s) => s.completed_at).length ?? 0;
  useEffect(() => {
    if (status !== "ready" || !exercises) return;
    const timer = setTimeout(() => void keepHistory(supabase, exercises.split("\n")), 4000);
    return () => clearTimeout(timer);
  }, [status, exercises, finishedSessions, supabase]);

  // The celebration fires on the tick that makes the day count, wherever
  // that tick happens (Home, Food, or finishing a session).
  const [celebrating, setCelebrating] = useState(false);
  const previous = useRef<{ date: string; complete: boolean } | null>(null);
  const dayDate = day?.date;
  const dayComplete = day?.complete;
  const showingExample = example !== null;
  useEffect(() => {
    // The tutorial's example day is not the person's own, so it neither celebrates nor counts as "before".
    if (showingExample) return;
    if (status !== "ready" || dayDate === undefined || dayComplete === undefined) return;
    const prev = previous.current;
    if (onboarded && prev && prev.date === dayDate && !prev.complete && dayComplete) {
      setCelebrating(true);
    }
    previous.current = { date: dayDate, complete: dayComplete };
  }, [status, dayDate, dayComplete, onboarded, showingExample]);

  const closeCelebration = useCallback(() => setCelebrating(false), []);
  // A workout that has just finished shows its own screen first; the day's waits its turn.
  const dayMomentHeld = useDayMomentHeld();

  // Someone new is on their way to setup. Nothing shows until it opens, or an empty Today flashes past.
  const heading = status === "ready" && onboarded === false && !onOnboarding;

  // Opening the app: the splash stays until the first screen has its data, and the screen
  // stays hidden under it until then, so its entrance plays as it is uncovered.
  const launched = useLaunch(status !== "loading" && !heading);

  // The tutorial walks the tabs, so it waits for setup to be over and never opens on top of it.
  const touring = tourDue && status === "ready" && onboarded === true && !onOnboarding;

  // A badge earned by the same tap waits for the day's and the workout's moments, then takes the screen.
  const settled = launched && onboarded === true && !touring && !onOnboarding;
  const newBadges = useNewBadges(settled);
  const badgeShown = settled && !celebrating && !dayMomentHeld ? newBadges.badge : null;

  const showTabs = TAB_ROUTES.includes(pathname) && onboarded !== false;

  return (
    <FoodLoggerProvider>
      {/* One warm light behind every screen. Running keeps its own blue, and setup its photos. */}
      {area === "running" || area === "onboarding" ? null : <div aria-hidden="true" className="today-sky" />}
      {/* Rendered from the start, but not shown: un-hiding it is what starts each part's entrance. */}
      <div style={{ display: launched ? "contents" : "none" }}>{heading ? null : children}</div>
      <AnimatePresence initial={false}>{showTabs && launched ? <TabBar key="tabs" /> : null}</AnimatePresence>
      {launched && onboarded && !touring && !onOnboarding ? <LiveWorkoutBar /> : null}
      {launched && onboarded && !touring && !onOnboarding ? <RunBar /> : null}
      <DayComplete
        open={celebrating && !dayMomentHeld}
        full={day?.full ?? false}
        streak={streak}
        onClose={closeCelebration}
      />
      <BadgeEarned badge={badgeShown} more={newBadges.more} onNext={newBadges.dismiss} onCloseAll={newBadges.dismissAll} />
      {touring && launched && data && day ? (
        <Tour
          day={day}
          hasWorkouts={data.workouts.length > 0}
          example={showingExample}
        />
      ) : null}
      {launched && onboarded && !touring && !onOnboarding && !celebrating && !badgeShown ? <MonthReview /> : null}
      {/* Last, so it sits over the camera when the first photo is about to be sent. */}
      <ScanConsent />
    </FoodLoggerProvider>
  );
}
