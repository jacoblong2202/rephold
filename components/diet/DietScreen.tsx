"use client";

import { AnimatePresence } from "framer-motion";
import { GrowRow, RollingNumber } from "@/components/ui/motion";
import {
  Camera,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  Flame,
  ImagePlus,
  PencilLine,
  Plus,
  Target,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { ErrorState, PageHeader, Screen, Skeleton } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { addDays, formatLong, formatTime, weekDates, WEEKDAY_LETTER, WEEKDAY_LONG, weekdayOf } from "@/lib/dates";
import { computeDay } from "@/lib/day";
import {
  canScanLive,
  estimateFacts,
  prepareImage,
  readFacts,
  recentFoods,
  scanFood,
  SCAN_MESSAGE,
  type FoodEstimate,
  type ScanFailure,
} from "@/lib/food";
import { haptic } from "@/lib/haptics";
import { logFloor, useStore, type FoodEntry } from "@/lib/store";
import { FoodForm } from "./FoodSheet";
import { Nutrition, servingOf, servingsEntry, type NutritionFood } from "./Nutrition";
import { peekScan, takeScan } from "@/lib/scanHandoff";
import { Gauge, MacroTile } from "@/components/today/cards";
import { GoalsSheet, goalsSet } from "./MacroGoals";
import { QuickAdd } from "./QuickAdd";
import { Scanner } from "./Scanner";

/** A scan on its way to becoming a logged meal. */
type Scan =
  | { phase: "analysing"; thumb: string | null; image: string | null }
  | { phase: "result"; thumb: string; image: string; estimate: FoodEstimate; rescanning: boolean }
  // Estimated from a typed description, so there is no photo to show or send again.
  | { phase: "described"; thumb: null; estimate: FoodEstimate }
  | { phase: "error"; thumb: string | null; image: string | null; code: ScanFailure; note?: string };

const WORKING = "Analysing your photo";
/** The limits on scanning. Trying again straight away would only meet the same answer. */
const AT_LIMIT: ScanFailure[] = ["too_fast", "daily_limit", "monthly_limit"];
/** How long the tick holds over the photo before the result rises. */
const TICK_BEAT_MS = 420;

export function DietScreen() {
  const {
    status,
    data,
    day,
    today,
    reload,
    addProtein,
    addFood,
    updateFood,
    removeProtein,
    addMeal,
    deleteMeal,
    toast,
  } = useStore();
  const [sheet, setSheet] = useState<"meal" | "food" | "nutrition" | "detail" | "edit" | "quick" | null>(null);
  // The day on show. Null is today, so the page follows midnight on its own.
  const [viewDate, setViewDate] = useState<string | null>(null);
  // The full-screen camera: live where the page allows one, the wait after any photo, and the
  // photo that stays behind its result.
  const [scanner, setScanner] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editingMeals, setEditingMeals] = useState(false);
  const [goals, setGoals] = useState(false);
  const [allAgain, setAllAgain] = useState(false);
  const [scan, setScan] = useState<Scan | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  // Each scan gets a number, so a late answer to a dismissed one is ignored.
  const run = useRef(0);
  // Set when a photo goes off from the camera screen, so its answer can land there first.
  const scanFresh = useRef(false);
  // Whether the camera screen is up, for an answer that arrives later.
  const scannerUp = useRef(false);
  useEffect(() => {
    scannerUp.current = scanner;
  }, [scanner]);

  const failed = (code: ScanFailure, thumb: string | null = null, image: string | null = null, note?: string) => {
    haptic("warning");
    setScan({ phase: "error", thumb, image, code, note });
    // A photo with no food in it is answered over the photo itself, one tap from another go.
    if (code !== "no_food") setScanner(false);
    setSheet((open) => (open === "food" || open === "nutrition" ? null : open));
  };

  async function analyse(image: string, thumb: string, hint?: string) {
    const mine = ++run.current;
    const result = await scanFood(image, hint);
    if (mine !== run.current) return;
    if (result.ok && !result.estimate.isFood) {
      failed("no_food", thumb, image, result.estimate.note);
    } else if (result.ok) {
      haptic("success");
      // The camera stays where it is: a tick lands on the photo, then the result rises over it.
      // With the camera closed, or on a second go from the sheet itself, there is nothing to wait for.
      const fresh = scanFresh.current && scannerUp.current;
      scanFresh.current = false;
      setScan({ phase: "result", thumb, image, estimate: result.estimate, rescanning: false });
      if (!fresh) {
        setSheet("nutrition");
        return;
      }
      setTimeout(() => {
        if (mine === run.current) setSheet("nutrition");
      }, TICK_BEAT_MS);
    } else {
      failed(result.code, thumb, image);
    }
  }

  /**
   * Starts a scan. Where the page may use the camera this opens it; everywhere else, or
   * when asked to, the phone's own camera takes the photo.
   */
  function open(phone = false) {
    setSheet(null);
    // A new scan replaces whatever went wrong with the last one.
    setScan((s) => (s?.phase === "error" ? null : s));
    if (!phone && canScanLive()) {
      setScanner(true);
      return;
    }
    setScanner(false);
    cameraRef.current?.click();
  }

  const choosePhoto = () => libraryRef.current?.click();

  /** Takes one photo through to a result, whichever camera it came from. */
  async function onFile(file: File) {
    const mine = ++run.current;
    setSheet(null);
    // The camera screen shows the wait, with the photo in it as soon as that is ready.
    setScan({ phase: "analysing", thumb: null, image: null });
    setScanner(true);
    scanFresh.current = true;

    try {
      const { image, thumb } = await prepareImage(file);
      if (mine !== run.current) return;
      setScan({ phase: "analysing", thumb, image });
      void analyse(image, thumb);
    } catch {
      if (mine === run.current) failed("bad_photo");
    }
  }

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Clear it, so picking the same photo twice still fires.
    e.target.value = "";
    if (file) void onFile(file);
  }

  // A scan asked for on Today arrives here: a photo already taken, or the live camera to open.
  useEffect(() => {
    const waiting = peekScan();
    if (!waiting) return;
    const timer = setTimeout(() => {
      if (!takeScan(waiting)) return;
      if (waiting.kind === "file") void onFile(waiting.file);
      else if (waiting.kind === "type") setSheet("quick");
      else if (waiting.kind === "detail") {
        setViewDate(null);
        setDetailId(waiting.id);
        setSheet("detail");
      } else open();
    }, 0);
    return () => clearTimeout(timer);
  });

  const dismissScan = () => {
    run.current++;
    setScan(null);
    setScanner(false);
  };

  /** Closes the meal sheet, and the photo behind it when it rose over one. */
  const closeFood = () => {
    setSheet(null);
    if (scan?.phase !== "analysing") setScanner(false);
  };

  const logFood = (food: FoodEntry) => {
    // Whatever is logged goes to the day on show.
    addFood(food, viewDate ?? undefined);
    closeFood();
    if (scan?.phase === "result" || scan?.phase === "described") dismissScan();
  };

  if (status === "error") {
    return (
      <Screen className="today !px-4">
        <PageHeader title="Diet" />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }

  if (status === "loading" || !data || !day || !today) {
    return (
      <Screen className="today !px-4">
        <PageHeader title="Diet" />
        <div role="status" aria-label="Loading diet" className="space-y-3">
          <Skeleton className="h-[56px] w-full" />
          <Skeleton className="h-[300px] w-full !rounded-[24px]" />
          <Skeleton className="h-[200px] w-full !rounded-[24px]" />
        </div>
      </Screen>
    );
  }

  // Food is loaded from last Monday on, so that is as far back as the page can go.
  const date = viewDate && viewDate < today && viewDate >= logFloor(today) ? viewDate : today;
  const isToday = date === today;
  const shown = isToday ? day : computeDay(data, date);
  const dayName = WEEKDAY_LONG[weekdayOf(date)];
  const logs = data.proteinLogs.filter((l) => l.date === date);
  const meals = logs.filter((l) => l.calories !== null);
  // Foods from other days, one tap from being logged again. What is already on this day is left out.
  const onDay = new Set(recentFoods(logs, Infinity).map((f) => f.key));
  const again = recentFoods(data.proteinLogs, 24)
    .filter((f) => !onDay.has(f.key))
    .slice(0, 8);
  const pending = scan?.phase === "result" || scan?.phase === "described";
  const busy = scan?.phase === "analysing";
  const failure =
    scan?.phase === "error"
      ? {
          title: SCAN_MESSAGE[scan.code].title,
          body: [scan.note, SCAN_MESSAGE[scan.code].body].filter(Boolean).join(" "),
        }
      : null;
  const noFood = scan?.phase === "error" && scan.code === "no_food" ? scan : null;
  // The answer is in and the camera is still up: its sheet rises over the photo.
  const landed = scan?.phase === "result" && scanner ? scan : null;
  const onScanner = scan?.phase === "analysing" ? scan : (noFood ?? landed);
  const detail = detailId ? (logs.find((l) => l.id === detailId) ?? null) : null;

  // The one food on the Nutrition screen: an estimate waiting to be logged, or a food from the log.
  const estimated = sheet === "nutrition" && (scan?.phase === "result" || scan?.phase === "described") ? scan : null;
  const viewing = sheet === "detail" ? detail : null;
  const nutrition: NutritionFood | null = estimated
    ? {
        key: `${estimated.estimate.name}-${estimated.estimate.calories}-${estimated.estimate.protein}`,
        name: estimated.estimate.name,
        time: null,
        thumb: estimated.thumb,
        serving: {
          calories: estimated.estimate.calories,
          protein: estimated.estimate.protein,
          carbs: estimated.estimate.carbs,
          fat: estimated.estimate.fat,
          facts: estimateFacts(estimated.estimate),
        },
        servings: 1,
        items: estimated.estimate.items,
        note: [
          estimated.estimate.confidence === "high" ? "An estimate." : "A rough estimate.",
          estimated.estimate.note,
          "Change anything that looks off with Edit the numbers.",
        ]
          .filter(Boolean)
          .join(" "),
      }
    : viewing
      ? {
          key: viewing.id,
          name: viewing.label?.trim() || "Protein",
          time: viewing.created_at,
          thumb: viewing.thumb,
          ...servingOf(
            { calories: viewing.calories, protein: viewing.grams, carbs: viewing.carbs_g ?? 0, fat: viewing.fat_g ?? 0 },
            readFacts(viewing.facts),
          ),
        }
      : null;
  const mealSaved = (name: string, protein: number, calories: number | null) =>
    data.savedMeals.some((m) => m.name === name && m.grams === protein && m.calories === calories);

  return (
    <Screen className="today !px-4">
      <PageHeader
        title="Diet"
        trailing={
          <>
            <IconButton label={goalsSet(data.profile) ? "Goals" : "Set goals"} onClick={() => setGoals(true)}>
              <Target className="size-[21px]" strokeWidth={1.9} aria-hidden="true" />
            </IconButton>
            <IconButton label="Diet progress" href="/progress?open=food&from=diet">
              <ChartNoAxesColumn className="size-[21px]" strokeWidth={1.9} aria-hidden="true" />
            </IconButton>
          </>
        }
      />

      <DietWeek
        date={date}
        today={today}
        caloriesOn={(d) => (d === today ? day.calories : computeDay(data, d).calories)}
        goal={data.profile.calorie_target}
        onPick={(next) => {
          haptic("selection");
          setViewDate(next === today ? null : next);
        }}
      />

      {/* The same card as on Today: calories against the goal, a dial for each macro, and the camera. */}
      <section
        data-tour="eaten"
        className="pane"
        aria-label={isToday ? "Eaten today" : `Eaten on ${dayName}`}
      >
        <CalorieHead
          key={date}
          label={isToday ? "Calories" : formatLong(date)}
          calories={shown.calories}
          goal={data.profile.calorie_target}
        />
        <ul className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3" aria-label="Macros">
          <MacroTile kind="protein" total={shown.proteinTotal} goal={shown.proteinTarget} />
          <MacroTile kind="carbs" total={shown.carbs} goal={data.profile.carbs_target_g} />
          <MacroTile kind="fat" total={shown.fat} goal={data.profile.fat_target_g} />
        </ul>
        {meals.length < logs.length ? (
          <p className="pt-3 text-center text-caption text-ink-3">Entries without calories count towards protein only.</p>
        ) : null}
        {isToday ? null : (
          <div className="flex items-center justify-between gap-3 pt-3">
            <p className="text-callout text-ink-2" role="status">
              Anything you add now goes on {dayName}.
            </p>
            <button
              type="button"
              onClick={() => setViewDate(null)}
              className="pressable -my-2 min-h-11 shrink-0 rounded-full px-3 text-callout font-semibold text-ink"
            >
              Back to today
            </button>
          </div>
        )}
        <div className="flex gap-2 pt-3">
          <Button variant="primary" size="md" className="flex-1 !px-4 !shadow-none" onClick={() => open()} disabled={busy}>
            <Camera className="size-5" strokeWidth={1.8} aria-hidden="true" />
            Scan food
          </Button>
          <IconButton label="Choose photo" onClick={choosePhoto} disabled={busy} className="!size-[52px] disabled:opacity-40">
            <ImagePlus className="size-5" strokeWidth={1.8} aria-hidden="true" />
          </IconButton>
          <IconButton
            label="Describe a meal"
            onClick={() => setSheet("quick")}
            disabled={pending}
            className="!size-[52px] disabled:opacity-40"
          >
            <PencilLine className="size-5" strokeWidth={1.8} aria-hidden="true" />
          </IconButton>
        </div>
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onPick}
        />
        <input
          ref={libraryRef}
          type="file"
          accept="image/*"
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onPick}
        />
      </section>

      <h2 className="eyebrow px-1 pt-3">{isToday ? "Today's log" : `${dayName}'s log`}</h2>

      {scan?.phase === "analysing" && !scanner ? (
        <div className="pane flex items-center gap-3" role="status" aria-label={WORKING}>
          <Thumb src={scan.thumb} />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-body font-semibold">{WORKING}</p>
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <IconButton
            label="Cancel the scan"
            onClick={dismissScan}
            className="border-transparent bg-transparent text-ink-3"
          >
            <X className="size-[18px]" aria-hidden="true" />
          </IconButton>
        </div>
      ) : null}

      {pending && sheet !== "food" && !landed ? (
        <div className="pane space-y-3">
          <div className="flex items-center gap-3">
            <Thumb src={scan.thumb} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-body font-semibold">
                {scan.estimate.isFood ? scan.estimate.name : "No food spotted"}
              </p>
              <p className="num truncate text-callout text-ink-2">
                {scan.estimate.isFood ? `${scan.estimate.calories} kcal · not logged yet` : "Not logged"}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="primary" className="flex-1" onClick={() => setSheet("food")}>
              Review and log
            </Button>
            <Button size="sm" variant="ghost" onClick={dismissScan}>
              Discard
            </Button>
          </div>
        </div>
      ) : null}

      {scan?.phase === "error" && failure && !(noFood && scanner) ? (
        <div className="pane space-y-3" role="alert">
          <div className="flex items-start gap-3">
            {scan.thumb ? <Thumb src={scan.thumb} /> : null}
            <div className="min-w-0 flex-1">
              <p className="text-body font-semibold">{failure.title}</p>
              <p className="text-callout text-ink-2">{failure.body}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {scan.code === "not_configured" || scan.code === "signed_out" || AT_LIMIT.includes(scan.code) ? null : (
              <Button
                size="sm"
                onClick={() => {
                  const { image, thumb } = scan;
                  // A photo that reached the server can simply be sent again.
                  if (image && thumb && scan.code !== "bad_photo" && scan.code !== "no_food") {
                    setScan({ phase: "analysing", thumb, image });
                    setScanner(true);
                    scanFresh.current = true;
                    void analyse(image, thumb);
                  } else {
                    open();
                  }
                }}
              >
                {noFood ? "Take another photo" : "Try again"}
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => {
                dismissScan();
                setSheet("food");
              }}
            >
              Add by hand
            </Button>
            <Button size="sm" variant="ghost" onClick={dismissScan}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}

      {logs.length === 0 ? (
        scan ? null : (
          <p className="pane text-callout text-ink-2">
            {isToday
              ? "Nothing logged yet today. Scan a meal to get its calories, protein, carbs and fat."
              : `Nothing logged on ${dayName}. Add what you ate and it counts towards that day.`}
          </p>
        )
      ) : (
        <ul key={date} className="pane !p-2">
          <AnimatePresence initial={false}>
            {[...logs].reverse().map((log) => (
              <GrowRow key={log.id} className="flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    setDetailId(log.id);
                    setSheet("detail");
                  }}
                  aria-label={`${log.label ?? "Protein"}, ${
                    log.calories !== null ? `${log.calories} kilocalories` : `${log.grams} grams of protein`
                  }. Show details`}
                  className="pressable flex min-h-[64px] min-w-0 flex-1 items-center gap-3 rounded-tile py-2 pl-2 pr-1 text-left active:bg-fill"
                >
                  {log.calories !== null ? <Thumb src={log.thumb} small /> : null}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-semibold">{log.label ?? "Protein"}</span>
                    <span className="num block truncate text-caption text-ink-2">
                      {log.calories !== null
                        ? `P ${log.grams} · C ${log.carbs_g ?? 0} · F ${log.fat_g ?? 0} g`
                        : "Protein only"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block">
                      <span className="num text-headline font-bold">{log.calories ?? log.grams}</span>{" "}
                      <span className="text-caption text-ink-2">{log.calories !== null ? "kcal" : "g"}</span>
                    </span>
                    <span className="num block text-caption text-ink-3">{formatTime(log.created_at)}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden="true" />
                </button>
              </GrowRow>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {again.length > 0 ? (
        <section aria-label="Log again" className="pane !pb-1">
          <h2 className="eyebrow">Log again</h2>
          <ul key={date} className="pt-1">
            <AnimatePresence initial={false}>
              {again.slice(0, allAgain ? again.length : AGAIN_SHOWN).map((food) => (
                <GrowRow key={food.key} className="flex min-h-[60px] items-center gap-3.5 border-line [&:not(:first-child)]:border-t">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-medium">{food.name}</span>
                    {food.calories !== null ? (
                      <span className="num block text-caption font-medium text-ink-3">P {food.protein} g</span>
                    ) : null}
                  </span>
                  <span className="num shrink-0 text-[1.1875rem] text-[#ffc7b6]">
                    {food.calories !== null ? food.calories : `${food.protein} g`}
                  </span>
                  <IconButton
                    label={`Log ${food.name} again, ${
                      food.calories !== null ? `${food.calories} kilocalories` : `${food.protein} grams of protein`
                    }`}
                    onClick={() => {
                      if (food.calories !== null) addFood({ ...food, calories: food.calories }, date);
                      else addProtein(food.protein, food.name, date);
                    }}
                  >
                    <Plus className="size-[19px]" strokeWidth={1.9} aria-hidden="true" />
                  </IconButton>
                </GrowRow>
              ))}
            </AnimatePresence>
          </ul>
          {again.length > AGAIN_SHOWN ? (
            <button
              type="button"
              onClick={() => setAllAgain((v) => !v)}
              aria-expanded={allAgain}
              className="pressable flex min-h-11 w-full items-center justify-between border-t border-line text-callout font-medium text-ink-2"
            >
              {allAgain ? "Show fewer" : `${again.length - AGAIN_SHOWN} more to log again`}
              <ChevronRight
                className={`size-[18px] transition-transform duration-300 ease-out-quint ${allAgain ? "-rotate-90" : "rotate-90"}`}
                aria-hidden="true"
              />
            </button>
          ) : null}
        </section>
      ) : null}

      <div className="flex min-h-11 items-center justify-between px-1 pt-1">
        <h2 className="eyebrow">Saved meals</h2>
        {
          data.savedMeals.length > 0 ? (
            <button
              type="button"
              onClick={() => setEditingMeals((v) => !v)}
              className="pressable -mr-1 min-h-11 rounded-full px-3 text-callout font-semibold text-ink-2"
              aria-pressed={editingMeals}
            >
              {editingMeals ? "Done" : "Edit"}
            </button>
          ) : null
        }
      </div>
      {data.savedMeals.length === 0 ? (
        <button
          type="button"
          onClick={() => setSheet("meal")}
          className="pane pressable flex w-full items-center gap-3 text-left"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-fill text-ink-2">
            <Utensils className="size-5" aria-hidden="true" />
          </span>
          <span>
            <span className="block text-body font-semibold">Save a meal you eat often</span>
            <span className="block text-callout text-ink-2">Then it&apos;s one tap to log.</span>
          </span>
        </button>
      ) : (
        <ul className="pane !p-2">
          <AnimatePresence initial={false}>
            {data.savedMeals.map((meal) => (
              <GrowRow key={meal.id} className="flex items-center">
                <button
                  type="button"
                  disabled={editingMeals}
                  onClick={() =>
                    meal.calories !== null
                      ? addFood(
                          {
                            name: meal.name,
                            calories: meal.calories,
                            protein: meal.grams,
                            carbs: meal.carbs_g ?? 0,
                            fat: meal.fat_g ?? 0,
                            thumb: meal.thumb,
                          },
                          date,
                        )
                      : addProtein(meal.grams, meal.name, date)
                  }
                  aria-label={
                    meal.calories !== null
                      ? `Log ${meal.name}, ${meal.calories} kilocalories`
                      : `Log ${meal.name}, ${meal.grams} grams of protein`
                  }
                  className="pressable flex min-h-[64px] min-w-0 flex-1 items-center gap-3 rounded-tile px-2 py-2 text-left active:bg-fill disabled:pointer-events-none"
                >
                  {meal.calories !== null ? <Thumb src={meal.thumb} small /> : null}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-semibold">{meal.name}</span>
                    {meal.calories !== null ? (
                      <span className="num block truncate text-caption text-ink-2">
                        P {meal.grams} · C {meal.carbs_g ?? 0} · F {meal.fat_g ?? 0} g
                      </span>
                    ) : (
                      <span className="block truncate text-caption text-ink-2">Protein only</span>
                    )}
                  </span>
                  <span className="shrink-0">
                    <span className="num text-headline font-bold">{meal.calories ?? meal.grams}</span>{" "}
                    <span className="text-caption text-ink-2">{meal.calories !== null ? "kcal" : "g"}</span>
                  </span>
                  {!editingMeals ? (
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-fill-strong">
                      <Plus className="size-[18px]" aria-hidden="true" />
                    </span>
                  ) : null}
                </button>
                {editingMeals ? (
                  <IconButton label={`Delete ${meal.name}`} onClick={() => deleteMeal(meal.id)} className="text-danger">
                    <Trash2 className="size-[18px]" aria-hidden="true" />
                  </IconButton>
                ) : null}
              </GrowRow>
            ))}
          </AnimatePresence>
          <li>
            <button
              type="button"
              onClick={() => setSheet("meal")}
              className="pressable flex min-h-[52px] w-full items-center gap-2 rounded-tile px-2 text-callout font-semibold text-ink-2 active:bg-fill"
            >
              <Plus className="size-4" aria-hidden="true" />
              Save another meal
            </button>
          </li>
        </ul>
      )}

      {/* Before the sheets, so a result rises over the photo it came from. */}
      <Scanner
        open={scanner}
        live={canScanLive()}
        still={onScanner?.image ? `data:image/jpeg;base64,${onScanner.image}` : null}
        working={scan?.phase === "analysing"}
        done={Boolean(landed)}
        notice={noFood ? failure : null}
        onRetake={() => {
          dismissScan();
          open();
        }}
        onByHand={() => {
          dismissScan();
          setSheet("food");
        }}
        onShot={(file) => void onFile(file)}
        onLibrary={choosePhoto}
        onPhoneCamera={() => open(true)}
        onClose={() => (noFood ? dismissScan() : setScanner(false))}
      />

      <Nutrition
        food={nutrition}
        title={estimated ? "Check and log" : "Logged food"}
        onClose={() => (estimated ? closeFood() : setSheet(null))}
        saved={
          nutrition
            ? mealSaved(
                nutrition.name,
                Math.round(nutrition.serving.protein * nutrition.servings),
                nutrition.serving.calories === null ? null : Math.round(nutrition.serving.calories * nutrition.servings),
              )
            : false
        }
        onSave={(servings) => {
          if (!nutrition) return;
          const meal = servingsEntry(nutrition.name, nutrition.thumb, nutrition.serving, servings);
          void addMeal(meal.name, meal.protein, nutrition.serving.calories === null ? undefined : meal);
          toast({ title: `Saved ${meal.name} to your meals` });
        }}
        actions={
          estimated
            ? [{ label: "Edit the numbers", icon: PencilLine, onClick: () => setSheet("food") }]
            : viewing
              ? [
                  {
                    label: viewing.calories !== null ? "Edit the numbers" : "Add calories, carbs and fat",
                    icon: PencilLine,
                    onClick: () => setSheet("edit"),
                  },
                  {
                    label: isToday ? "Remove from today" : `Remove from ${dayName}`,
                    icon: Trash2,
                    danger: true,
                    onClick: () => {
                      setSheet(null);
                      removeProtein(viewing.id);
                    },
                  },
                ]
              : []
        }
        onFix={
          estimated?.phase === "result"
            ? (hint) => {
                setScan({ ...estimated, rescanning: true });
                void analyse(estimated.image, estimated.thumb, hint);
              }
            : undefined
        }
        fixing={estimated?.phase === "result" && estimated.rescanning}
        doneLabel={estimated ? "Log meal" : "Done"}
        onDone={(servings) => {
          if (!nutrition) return;
          if (estimated) {
            logFood(servingsEntry(nutrition.name, nutrition.thumb, nutrition.serving, servings));
          } else if (viewing) {
            // Only a changed amount is worth saving again.
            if (viewing.calories !== null && Math.abs(servings - nutrition.servings) > 0.001) {
              updateFood(viewing.id, servingsEntry(nutrition.name, nutrition.thumb, nutrition.serving, servings));
            }
            setSheet(null);
          }
        }}
      />

      <Sheet open={sheet === "food"} onClose={closeFood} title={pending ? "Check and log" : "Add a meal"}>
        {sheet !== "food" ? null : scan?.phase === "described" ? (
          <FoodForm thumb={null} estimate={scan.estimate} source="what you typed" onLog={logFood} />
        ) : scan?.phase === "result" ? (
          <FoodForm
            // A re-estimate brings new numbers, so the form starts over with them.
            key={`${scan.estimate.name}-${scan.estimate.calories}-${scan.estimate.protein}`}
            thumb={scan.thumb}
            estimate={scan.estimate}
            rescanning={scan.rescanning}
            onRescan={(hint) => {
              setScan({ ...scan, rescanning: true });
              void analyse(scan.image, scan.thumb, hint);
            }}
            onLog={logFood}
          />
        ) : (
          <FoodForm thumb={null} estimate={null} onLog={logFood} />
        )}
      </Sheet>

      <Sheet open={sheet === "meal"} onClose={() => setSheet(null)} title="Save a meal">
        {sheet === "meal" ? (
          <FoodForm
            thumb={null}
            estimate={null}
            submitLabel="Save meal"
            onLog={(food) => {
              void addMeal(food.name, food.protein, food);
              setSheet(null);
              toast({ title: `Saved ${food.name}` });
            }}
          />
        ) : null}
      </Sheet>

      <Sheet open={sheet === "quick"} onClose={() => setSheet(null)} title="Add a meal">
        {sheet === "quick" ? (
          <QuickAdd
            logs={data.proteinLogs}
            meals={data.savedMeals}
            onPick={(food) => {
              setSheet(null);
              if (food.calories !== null) addFood({ ...food, calories: food.calories }, date);
              else addProtein(food.protein, food.name, date);
            }}
            onEstimate={(estimate) => {
              haptic("success");
              setScan({ phase: "described", thumb: null, estimate });
              setSheet("nutrition");
            }}
            onByHand={() => setSheet("food")}
          />
        ) : null}
      </Sheet>

      <Sheet open={sheet === "edit" && Boolean(detail)} onClose={() => setSheet(null)} title="Edit food">
        {sheet === "edit" && detail ? (
          <FoodForm
            key={detail.id}
            thumb={detail.thumb}
            estimate={null}
            initial={{
              name: detail.label ?? "",
              calories: detail.calories ?? 0,
              protein: detail.grams,
              carbs: detail.carbs_g ?? 0,
              fat: detail.fat_g ?? 0,
              thumb: detail.thumb,
            }}
            submitLabel="Save changes"
            onLog={(food) => {
              updateFood(detail.id, food);
              setSheet(null);
            }}
          />
        ) : null}
      </Sheet>

      <GoalsSheet open={goals} onClose={() => setGoals(false)} />
    </Screen>
  );
}

function Thumb({ src, small = false }: { src: string | null; small?: boolean }) {
  const box = small ? "size-12 shrink-0 rounded-control" : "size-14 shrink-0 rounded-tile";
  if (!src) {
    return (
      <span className={`${box} grid place-items-center bg-fill text-ink-2`}>
        <Utensils className="size-5" aria-hidden="true" />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- a tiny data URL made on the device
  return <img src={src} alt="" className={`${box} object-cover`} />;
}

/** How many foods "log again" lists before it folds the rest away. */
const AGAIN_SHOWN = 3;

/** The top of the calories card: what was eaten against the goal, and a dial of how far that is. Tapping swaps eaten for left. */
function CalorieHead({ label, calories, goal }: { label: string; calories: number; goal: number | null }) {
  const [showLeft, setShowLeft] = useState(false);
  const whole = (n: number) => n.toLocaleString("en-GB");
  const left = goal === null ? null : goal - calories;
  const leftShown = showLeft && left !== null;
  return (
    <button
      type="button"
      onClick={() => {
        if (left === null) return;
        haptic("selection");
        setShowLeft((v) => !v);
      }}
      aria-label={
        left === null
          ? `${whole(calories)} kilocalories eaten`
          : leftShown
            ? `${whole(Math.abs(left))} kilocalories ${left >= 0 ? "left" : "over"}. Show eaten`
            : `${whole(calories)} of ${whole(goal ?? 0)} kilocalories eaten. Show what is left`
      }
      className="pressable flex w-full items-center justify-between gap-3 rounded-[18px] text-left"
    >
      <span className="min-w-0">
        <span className="eyebrow block">{label}</span>
        <span key={leftShown ? "left" : "eaten"} className="num hero-in flex items-baseline gap-1.5 pt-2 text-[2.25rem] leading-10">
          <RollingNumber value={leftShown ? Math.abs(left) : calories} />
          {leftShown ? (
            <span className="text-[1rem] font-medium text-ink-2">kcal {left >= 0 ? "left" : "over"}</span>
          ) : goal !== null ? (
            <span className="text-ink-3">/ {whole(goal)}</span>
          ) : (
            <span className="text-[1rem] font-medium text-ink-2">kcal</span>
          )}
        </span>
      </span>
      <Gauge value={goal ? calories / goal : 0} size={76} stroke={8} color="var(--color-ink)">
        <span className="grid size-8 place-items-center rounded-full bg-cta text-on-cta">
          <Flame className="size-[18px] fill-current" strokeWidth={0} />
        </span>
      </Gauge>
    </button>
  );
}

/**
 * The week the day on show belongs to, a ring a day filled as far as that day's calories got.
 * Tapping a day opens it. Food is held from the Monday before last, so an arrow at the end
 * reaches the other of the two weeks.
 */
function DietWeek({
  date,
  today,
  caloriesOn,
  goal,
  onPick,
}: {
  date: string;
  today: string;
  caloriesOn: (date: string) => number;
  goal: number | null;
  onPick: (date: string) => void;
}) {
  const floor = logFloor(today);
  const week = weekDates(date);
  const earlier = addDays(week[0], -1);
  const later = addDays(week[6], 1);
  const arrow = "pressable grid h-11 w-6 shrink-0 place-items-center self-end text-ink-2";
  return (
    <nav aria-label="Day" className="flex items-end">
      {earlier >= floor ? (
        <button type="button" className={arrow} aria-label="Last week" onClick={() => onPick(earlier)}>
          <ChevronLeft className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </button>
      ) : null}
      <ol className="flex min-w-0 flex-1 justify-between">
        {week.map((d) => {
          const dow = weekdayOf(d);
          const on = d === date;
          const open = d <= today && d >= floor;
          const eaten = open ? caloriesOn(d) : 0;
          const share = goal ? Math.min(eaten / goal, 1) : eaten > 0 ? 1 : 0;
          return (
            <li key={d}>
              <button
                type="button"
                disabled={!open}
                aria-current={on ? "date" : undefined}
                aria-label={`${WEEKDAY_LONG[dow]}${d === today ? ", today" : ""}: ${eaten.toLocaleString("en-GB")} kilocalories`}
                onClick={() => onPick(d)}
                className="pressable flex w-9 flex-col items-center gap-1 rounded-2xl pb-1 pt-0.5 disabled:opacity-40"
              >
                <span className={`text-xs font-semibold leading-4 ${on ? "text-ink" : "text-ink-2"}`} aria-hidden="true">
                  {WEEKDAY_LETTER[dow]}
                </span>
                <span
                  className={`grid size-8 place-items-center rounded-full ${on ? "bg-[rgb(245_245_242/0.14)]" : ""}`}
                  aria-hidden="true"
                >
                  <svg width="28" height="28" viewBox="0 0 28 28" className="-rotate-90">
                    <circle cx="14" cy="14" r="11" fill="none" stroke="rgb(245 245 242 / 0.16)" strokeWidth="3.5" />
                    <circle
                      cx="14"
                      cy="14"
                      r="11"
                      fill="none"
                      stroke="var(--color-accent)"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      pathLength={100}
                      strokeDasharray={`${share * 100} 100`}
                      opacity={share > 0 ? 1 : 0}
                    />
                  </svg>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {later <= today ? (
        <button type="button" className={arrow} aria-label="This week" onClick={() => onPick(later)}>
          <ChevronRight className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </button>
      ) : null}
    </nav>
  );
}
