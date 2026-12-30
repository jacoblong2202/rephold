"use client";

import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "framer-motion";
import { ChevronLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { Button, IconButton } from "@/components/ui/Button";
import { ErrorState, Screen, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { todayISO } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import {
  bodyOf,
  CHAPTERS,
  clearSaved,
  DEFAULT_ANSWERS,
  desireOf,
  loadSaved,
  planAnswersOf,
  REVEALS,
  setsGoalWeight,
  settledGoalKg,
  settleRuler,
  stepsFor,
  storeSaved,
  SUPPLEMENTS,
  targetsOf,
  type Answers,
  type Billing,
  type StepId,
} from "@/lib/onboarding";
import { buildPlan } from "@/lib/planBuilder";
import { purchase } from "@/lib/purchases";
import { useStore } from "@/lib/store";
import { setTourDue } from "@/lib/tour";
import { asUnit } from "@/lib/units";
import { ART, Backdrop } from "./Backdrop";
import { StepDirection } from "./parts";
import { Paywall, PlanDock } from "./Paywall";
import { PlanRevealStep } from "./PlanReveal";
import { CommitStep, NoticesStep, VersionsStep } from "./steps/Close";
import { DesireStep, StruggleStep, TurnStep } from "./steps/Desire";
import { HabitsStep } from "./steps/Finish";
import {
  CostsStep,
  CostStep,
  GymPriceStep,
  GymStep,
  LastsStep,
  MoneyStep,
  NextYearStep,
  PlaybackStep,
  RestartsStep,
  SaysStep,
  YearsStep,
} from "./steps/History";
import { GoalStep, NameStep, WelcomeStep } from "./steps/Intro";
import { BuildingStep, Day90Step, DayOneStep, RecordStep, StretchesStep, TruthStep } from "./steps/Rebuild";
import { DaysStep, KitStep, WeekStep } from "./steps/Training";
import { AboutStep, GoalWeightStep, HeightStep, NumbersStep, WeightStep } from "./steps/Weight";

/**
 * Steps move as one strip, the next arriving as the last leaves, so the screen is never
 * blank between them. Whole transforms, so the phone's graphics chip does the moving.
 */
const SLIDE = {
  enter: (dir: number) => ({ transform: `translateX(${108 * dir}%)` }),
  centre: { transform: "translateX(0%)" },
  exit: (dir: number) => ({ transform: `translateX(${-108 * dir}%)` }),
};

/** What the one button says on each screen. Each names what comes next. */
const NEXT_LABEL: Record<Exclude<StepId, "paywall" | "commit" | "building">, string> = {
  welcome: "Start my 90 days",
  name: "Let's go",
  goal: "Continue",
  about: "Continue",
  truth: "I'll be honest",
  years: "Continue",
  restarts: "Continue",
  lasts: "Show me",
  cost: "Keep going",
  gym: "Continue",
  gymPrice: "Add it up",
  money: "Keep going",
  says: "Continue",
  costs: "Continue",
  playback: "And if I change nothing?",
  nextYear: "Continue",
  struggle: "Continue",
  turn: "Show me the 90 days",
  stretches: "Continue",
  record: "I'm going past it",
  desire: "Continue",
  notices: "Show me day 90",
  day90: "Build my 90 days",
  days: "Continue",
  kit: "Build my week",
  week: "I'm in",
  height: "Continue",
  weight: "Continue",
  goalWeight: "Continue",
  habits: "Build my Rebuild",
  numbers: "Looks right",
  versions: "I know which one",
  plan: "Start the Rebuild",
  dayOne: "Open today",
};

/** Questions that need an answer before the button works. */
const ANSWERED: Partial<Record<StepId, (a: Answers) => boolean>> = {
  name: (a) => a.name.trim().length > 0,
  about: (a) => a.sex !== null,
  years: (a) => a.years !== null,
  restarts: (a) => a.restarts !== null,
  lasts: (a) => a.lasts !== null,
  gym: (a) => a.gym !== null,
  says: (a) => a.says !== null,
  costs: (a) => a.costs.length > 0,
  nextYear: (a) => a.nextYear !== null,
  struggle: (a) => a.struggle !== null,
  desire: (a) => desireOf(a) !== null,
  notices: (a) => a.notices !== null,
  days: (a) => a.days.length > 0,
};

export function OnboardingScreen() {
  const { status, data, reload } = useStore();
  const preview = useSearchParams().has("preview");

  if (status === "error") {
    return (
      <Screen tabbed={false} className="justify-center">
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }
  if (status === "loading" || !data) {
    return (
      <Screen tabbed={false}>
        <div role="status" aria-label="Loading" className="space-y-4 pt-10">
          <Skeleton className="h-2 w-full" />
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-[52px] w-full !rounded-[16px]" />
        </div>
      </Screen>
    );
  }
  // Mounted only once the account has loaded, so its first state can read the device.
  return <Flow key={data.userId} userId={data.userId} preview={preview} />;
}

/** Where a saved flow reopens: its own screen if that still makes sense, else the last one that does. */
function startingPoint(userId: string, preview: boolean, fallback: Answers): { answers: Answers; step: StepId } {
  const saved = preview ? null : loadSaved(userId);
  if (!saved) return { answers: fallback, step: "welcome" };
  const steps = stepsFor(saved.answers);
  let step: StepId = steps.includes(saved.step) ? saved.step : "welcome";
  if (steps.indexOf(step) > steps.indexOf("about") && !saved.answers.sex) step = "about";
  else if (steps.indexOf(step) > steps.indexOf("weight") && !bodyOf(saved.answers)) step = "height";
  return { answers: saved.answers, step };
}

function Flow({ userId, preview }: { userId: string; preview: boolean }) {
  const router = useRouter();
  const { data, today: storeToday, updateProfile, saveWorkout, addHabit, logWeight } = useStore();
  const today = storeToday ?? todayISO();

  const [start] = useState(() =>
    startingPoint(userId, preview, {
      ...DEFAULT_ANSWERS,
      name: data?.profile.display_name ?? "",
      unit: asUnit(data?.profile.unit),
    }),
  );
  const [answers, setAnswers] = useState(start.answers);
  const [step, setStep] = useState(start.step);
  const [direction, setDirection] = useState(1);
  const reduced = useReducedMotion();
  const [moved, setMoved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [choosing, setChoosing] = useState<Billing | null>(null);
  // The plan plays first; its button to the paywall comes in once the numbers have landed.
  const [planReady, setPlanReady] = useState(false);
  // What a first try at saving already stored, so a second try never doubles it.
  const stored = useRef(new Set<string>());

  useEffect(() => {
    if (!preview) storeSaved(userId, { answers, step });
  }, [answers, step, userId, preview]);

  const set = (patch: Partial<Answers>) =>
    setAnswers((a) => ({
      ...a,
      ...patch,
      // A new reason for being here gets a new suggested goal weight.
      ...(patch.goal && patch.goal !== a.goal ? { goalKg: null } : null),
    }));

  const steps = stepsFor(answers);
  const index = steps.indexOf(step);
  const body = bodyOf(answers);

  const canContinue = ANSWERED[step]?.(answers) ?? true;

  const go = (to: StepId, dir: number) => {
    if (to === "plan") setPlanReady(false);
    // The building screen moves on by itself, so going back never stops on it.
    if (to === "building" && dir < 0) to = steps[steps.indexOf(to) - 1];
    setDirection(dir);
    setMoved(true);
    setStep(to);
  };

  async function finish() {
    if (preview) {
      // The page is kept alive behind the next one, so rewind it for the next replay.
      setAnswers(start.answers);
      setStep("welcome");
      setMoved(false);
      router.replace("/settings");
      return;
    }
    setSaving(true);
    const once = async (key: string, run: () => Promise<boolean>) => {
      if (stored.current.has(key)) return true;
      const ok = await run();
      if (ok) stored.current.add(key);
      return ok;
    };

    const targets = targetsOf(answers, today);
    const goalKg = setsGoalWeight(answers) && targets?.direction !== "hold" ? answers.goalKg : null;
    let ok = await updateProfile({
      display_name: answers.name.trim(),
      unit: answers.unit,
      ...(targets
        ? {
            calorie_target: targets.calories,
            protein_target_g: targets.protein,
            carbs_target_g: targets.carbs,
            fat_target_g: targets.fat,
          }
        : null),
      ...(goalKg !== null ? { goal_weight_kg: goalKg, goal_date: targets?.goalDate ?? null } : null),
    });

    if (ok && body) ok = await once("weight", () => logWeight(today, body.weightKg));
    for (const workout of buildPlan(planAnswersOf(answers))) {
      if (ok) ok = await once(`workout:${workout.name}`, async () => (await saveWorkout(workout)) !== null);
    }
    for (const name of answers.habits) {
      if (ok)
        ok = await once(`habit:${name}`, () =>
          addHabit({ name, kind: "habit", time_of_day: SUPPLEMENTS.includes(name) ? "morning" : "anytime" }),
        );
    }
    // Marking onboarding complete sends the shell to Today, where the tutorial is waiting.
    if (ok) {
      setTourDue(true);
      ok = await updateProfile({ onboarding_complete: true, first_day: today });
    }
    if (!ok) {
      setTourDue(false);
      return setSaving(false);
    }
    clearSaved(userId);
  }

  /** Tapping a price on the paywall: pay, then save the plan and open the app. */
  async function choose(billing: Billing) {
    if (choosing) return;
    haptic("success");
    setChoosing(billing);
    set({ billing });
    try {
      // Paid, so day one has started. Its button saves the plan and opens the app.
      if (preview || (await purchase(billing))) go("dayOne", 1);
    } finally {
      setChoosing(null);
    }
  }

  const next = () => {
    if (!canContinue || saving) return;
    // A ruler left where it opened still counts as an answer.
    const settled = { ...answers, ...settleRuler(answers, step) };
    const settledBody = bodyOf(settled);
    if (step === "weight" && settledBody && setsGoalWeight(settled)) {
      // Settle the goal weight now, so the next screens all read the same number.
      settled.goalKg = settledGoalKg(settled, settledBody);
    }
    setAnswers(settled);
    haptic("medium");
    if (step === "dayOne") return void finish();
    go(steps[index + 1], 1);
  };

  const chapter = CHAPTERS.findIndex((c) => c.steps.includes(step));
  const reveal = REVEALS.includes(step) && !ART[step];

  return (
    <MotionConfig reducedMotion="user">
      {/* Reveal screens lift the light behind them a little. */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none fixed inset-0 -z-[1] transition-opacity duration-700 motion-reduce:transition-none",
          reveal ? "opacity-100" : "opacity-0",
        )}
        style={{ background: "radial-gradient(95% 44% at 50% -8%, color-mix(in oklab, var(--color-signal) 13%, transparent), transparent 70%)" }}
      />

      <Backdrop step={step} />

      <Screen
        tabbed={false}
        className={
          step === "paywall" ? "!pb-[calc(var(--float-bottom)+210px)]" : "!pb-[calc(var(--float-bottom)+110px)]"
        }
      >
        <header className="flex min-h-11 items-center gap-3 pb-4 pt-1">
          {index > 0 && step !== "dayOne" ? (
            <IconButton
              label="Back"
              onClick={() => {
                haptic("light");
                go(steps[index - 1], -1);
              }}
              disabled={saving}
            >
              <ChevronLeft className="size-6" aria-hidden="true" />
            </IconButton>
          ) : null}
          {chapter >= 0 ? (
            <>
              <div
                className="flex flex-1 gap-1.5"
                role="progressbar"
                aria-label="Setup progress"
                aria-valuemin={1}
                aria-valuemax={CHAPTERS.length}
                aria-valuenow={chapter + 1}
                aria-valuetext={`${CHAPTERS[chapter].label}, part ${chapter + 1} of ${CHAPTERS.length}`}
              >
                {CHAPTERS.map((c, i) => {
                  const mine = c.steps.filter((s) => steps.includes(s));
                  const filled = i < chapter ? 1 : i > chapter ? 0 : (mine.indexOf(step) + 1) / mine.length;
                  return (
                    <span key={c.label} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/12">
                      <span
                        className="block h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none"
                        style={{ width: `${filled * 100}%` }}
                      />
                    </span>
                  );
                })}
              </div>
              <span className="min-w-[72px] whitespace-nowrap text-right text-callout font-medium text-ink-2" aria-hidden="true">
                {CHAPTERS[chapter].label}
              </span>
            </>
          ) : (
            <span className="flex-1" />
          )}
          {preview ? (
            <span className="rounded-full border border-line bg-fill px-2.5 py-1 text-caption font-semibold text-ink-2">
              Preview
            </span>
          ) : null}
        </header>

        {/* Both steps share one grid cell while they pass. This box stays put, so the page's own
            arrival animation plays once and not again on every step. */}
        <StepDirection.Provider value={direction}>
          <div className="steps -mx-5 grid grid-cols-[minmax(0,1fr)] overflow-x-clip px-5">
            <AnimatePresence initial={false} custom={direction}>
              <motion.div
                key={step}
                custom={direction}
                variants={SLIDE}
                initial="enter"
                animate="centre"
                exit="exit"
                transition={{ duration: reduced ? 0 : 0.44, ease: [0.32, 0.72, 0, 1] }}
                className="relative space-y-6 [grid-area:1/1]"
              >
                <FocusHeading enabled={moved} />
                {step === "welcome" ? <WelcomeStep today={today} /> : null}
                {step === "name" ? <NameStep answers={answers} set={set} today={today} onEnter={next} /> : null}
                {step === "goal" ? <GoalStep answers={answers} set={set} /> : null}
                {step === "about" ? <AboutStep answers={answers} set={set} /> : null}
                {step === "truth" ? <TruthStep /> : null}
                {step === "years" ? <YearsStep answers={answers} set={set} /> : null}
                {step === "restarts" ? <RestartsStep answers={answers} set={set} /> : null}
                {step === "lasts" ? <LastsStep answers={answers} set={set} /> : null}
                {step === "cost" ? <CostStep answers={answers} set={set} /> : null}
                {step === "gym" ? <GymStep answers={answers} set={set} /> : null}
                {step === "gymPrice" ? <GymPriceStep answers={answers} set={set} /> : null}
                {step === "money" ? <MoneyStep answers={answers} set={set} /> : null}
                {step === "says" ? <SaysStep answers={answers} set={set} /> : null}
                {step === "costs" ? <CostsStep answers={answers} set={set} /> : null}
                {step === "playback" ? <PlaybackStep answers={answers} set={set} /> : null}
                {step === "nextYear" ? <NextYearStep answers={answers} set={set} today={today} /> : null}
                {step === "struggle" ? <StruggleStep answers={answers} set={set} /> : null}
                {step === "turn" ? <TurnStep answers={answers} set={set} /> : null}
                {step === "stretches" ? <StretchesStep answers={answers} set={set} /> : null}
                {step === "record" ? <RecordStep answers={answers} set={set} /> : null}
                {step === "desire" ? <DesireStep answers={answers} set={set} today={today} /> : null}
                {step === "notices" ? <NoticesStep answers={answers} set={set} /> : null}
                {step === "day90" ? <Day90Step answers={answers} set={set} today={today} /> : null}
                {step === "days" ? <DaysStep answers={answers} set={set} today={today} /> : null}
                {step === "kit" ? <KitStep answers={answers} set={set} /> : null}
                {step === "week" ? <WeekStep answers={answers} set={set} /> : null}
                {step === "height" ? <HeightStep answers={answers} set={set} /> : null}
                {step === "weight" ? <WeightStep answers={answers} set={set} /> : null}
                {step === "goalWeight" ? <GoalWeightStep answers={answers} set={set} today={today} /> : null}
                {step === "habits" ? <HabitsStep answers={answers} set={set} /> : null}
                {step === "building" ? <BuildingStep answers={answers} today={today} onDone={next} /> : null}
                {step === "numbers" ? <NumbersStep answers={answers} set={set} today={today} /> : null}
                {step === "versions" ? <VersionsStep answers={answers} today={today} /> : null}
                {step === "commit" ? <CommitStep answers={answers} onDone={next} /> : null}
                {step === "plan" ? <PlanRevealStep answers={answers} today={today} onReady={() => setPlanReady(true)} /> : null}
                {step === "paywall" ? <Paywall answers={answers} today={today} onRestored={() => go("dayOne", 1)} /> : null}
                {step === "dayOne" ? <DayOneStep answers={answers} /> : null}
              </motion.div>
            </AnimatePresence>
          </div>
        </StepDirection.Provider>
      </Screen>

      {step === "paywall" ? (
        <PlanDock choosing={choosing} onChoose={choose} />
      ) : step === "commit" || step === "building" || (step === "plan" && !planReady) ? null : (
        <BottomBar>
          <Button variant="primary" size="lg" className="flex-1" onClick={next} disabled={!canContinue || saving}>
            {NEXT_LABEL[step]}
          </Button>
        </BottomBar>
      )}
    </MotionConfig>
  );
}

/** On each new screen, back to the top with the screen reader on its heading. */
function FocusHeading({ enabled }: { enabled: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const step = ref.current?.parentElement;
    if (!enabled || !step) return;
    // The step on its way out keeps its place on screen while the page goes back to the top.
    const scrolled = window.scrollY;
    if (scrolled > 0) {
      for (const other of step.parentElement?.children ?? []) {
        if (other !== step) (other as HTMLElement).style.top = `-${scrolled}px`;
      }
      window.scrollTo(0, 0);
    }
    step.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true });
  }, [enabled]);
  return <span ref={ref} hidden />;
}
