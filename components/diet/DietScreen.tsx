"use client";

import { AnimatePresence } from "framer-motion";
import { GrowRow, RollingNumber } from "@/components/ui/motion";
import {
  Camera,
  ChartNoAxesColumn,
  Check,
  ChevronLeft,
  ChevronRight,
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
import { ErrorState, PageHeader, Screen, SectionLabel, Skeleton } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { addDays, formatLong, formatTime, WEEKDAY_LONG, weekdayOf } from "@/lib/dates";
import { computeDay } from "@/lib/day";
import {
  canScanLive,
  prepareImage,
  recentFoods,
  scanFood,
  SCAN_MESSAGE,
  type FoodEstimate,
  type ScanFailure,
} from "@/lib/food";
import { haptic } from "@/lib/haptics";
import { logFloor, useStore, type FoodEntry } from "@/lib/store";
import { FoodForm } from "./FoodSheet";
import { LogDetail } from "./LogDetail";
import { peekScan, takeScan } from "@/lib/scanHandoff";
import { MACRO_TONE } from "@/lib/macros";
import { Bar, GoalsSheet, goalsSet } from "./MacroGoals";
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
  const [sheet, setSheet] = useState<"meal" | "food" | "detail" | "edit" | "quick" | null>(null);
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
    setSheet((open) => (open === "food" ? null : open));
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
        setSheet("food");
        return;
      }
      setTimeout(() => {
        if (mine === run.current) setSheet("food");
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
      else open();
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
      <Screen>
        <PageHeader title="Diet" />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }

  if (status === "loading" || !data || !day || !today) {
    return (
      <Screen>
        <PageHeader title="Diet" />
        <div role="status" aria-label="Loading diet" className="space-y-3">
          <Skeleton className="mx-auto mt-2.5 aspect-square w-full max-w-[224px] !rounded-full" />
          <Skeleton className="h-[72px] w-full" />
          <Skeleton className="h-[58px] w-full !rounded-full" />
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
  const stepDay = (by: number) => {
    const next = addDays(date, by);
    if (next > today || next < logFloor(today)) return;
    haptic("selection");
    setViewDate(next === today ? null : next);
  };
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

  return (
    <Screen>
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

      <section
        data-tour="eaten"
        className="relative pt-2.5"
        aria-label={isToday ? "Eaten today" : `Eaten on ${dayName}`}
      >
        <CalorieRing
          key={date}
          label={isToday ? "Today" : formatLong(date)}
          calories={shown.calories}
          goal={data.profile.calorie_target}
        />
        <IconButton
          label="The day before"
          onClick={() => stepDay(-1)}
          disabled={date <= logFloor(today)}
          className="!absolute left-0 top-2.5 disabled:opacity-40"
        >
          <ChevronLeft className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </IconButton>
        <IconButton
          label="The day after"
          onClick={() => stepDay(1)}
          disabled={isToday}
          className="!absolute right-0 top-2.5 disabled:opacity-40"
        >
          <ChevronRight className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </IconButton>

        <div className="grid grid-cols-3 gap-[22px] pt-[30px]" aria-label="Macros">
          <MacroColumn macro="protein" label="Protein" total={shown.proteinTotal} goal={shown.proteinTarget} />
          <MacroColumn macro="carbs" label="Carbs" total={shown.carbs} goal={data.profile.carbs_target_g} />
          <MacroColumn macro="fat" label="Fat" total={shown.fat} goal={data.profile.fat_target_g} />
        </div>
        {meals.length < logs.length ? (
          <p className="pt-3 text-center text-caption text-ink-3">Entries without calories count towards protein only.</p>
        ) : null}
      </section>

      {/* The camera first, then the two other ways in. */}
      <div className="pt-5">
        {isToday ? null : (
          <div className="flex items-center justify-between gap-3 pb-3 pl-1">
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
        <div className="flex gap-2.5">
          <Button variant="primary" size="lg" className="flex-1" onClick={() => open()} disabled={busy}>
            <Camera className="size-[21px]" strokeWidth={1.9} aria-hidden="true" />
            Scan food
          </Button>
          <IconButton label="Choose photo" onClick={choosePhoto} disabled={busy} className="!size-[58px] disabled:opacity-40">
            <ImagePlus className="size-[21px]" strokeWidth={1.9} aria-hidden="true" />
          </IconButton>
          <IconButton
            label="Describe a meal"
            onClick={() => setSheet("quick")}
            disabled={pending}
            className="!size-[58px] disabled:opacity-40"
          >
            <PencilLine className="size-5" strokeWidth={1.9} aria-hidden="true" />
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
      </div>

      {again.length > 0 ? (
        <section aria-label="Log again" className="pt-4">
          <ul key={date}>
            <AnimatePresence initial={false}>
              {again.slice(0, allAgain ? again.length : AGAIN_SHOWN).map((food) => (
                <GrowRow key={food.key} className="flex min-h-16 items-center gap-3.5">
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
              className="pressable flex min-h-11 w-full items-center justify-between text-callout font-medium text-ink-2"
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

      <SectionLabel>{isToday ? "Today's log" : `${dayName}'s log`}</SectionLabel>

      {scan?.phase === "analysing" && !scanner ? (
        <div className="material flex items-center gap-3 p-4" role="status" aria-label={WORKING}>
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
        <div className="material space-y-3 p-4">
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
        <div className="material space-y-3 p-4" role="alert">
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
          <p className="material p-4 text-callout text-ink-2">
            {isToday
              ? "Nothing logged yet today. Scan a meal to get its calories, protein, carbs and fat."
              : `Nothing logged on ${dayName}. Add what you ate and it counts towards that day.`}
          </p>
        )
      ) : (
        <ul key={date} className="material p-2">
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

      <SectionLabel
        trailing={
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
      >
        Saved meals
      </SectionLabel>
      {data.savedMeals.length === 0 ? (
        <button
          type="button"
          onClick={() => setSheet("meal")}
          className="material pressable flex w-full items-center gap-3 p-4 text-left"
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
        <ul className="material p-2">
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
              setSheet("food");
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

      <Sheet open={sheet === "detail" && Boolean(detail)} onClose={() => setSheet(null)} title="Logged food">
        {sheet === "detail" && detail ? (
          <LogDetail
            log={detail}
            saved={data.savedMeals.some(
              (m) => m.name === detail.label && m.grams === detail.grams && m.calories === detail.calories,
            )}
            onSave={() => {
              if (!detail.label) return;
              haptic("success");
              void addMeal(
                detail.label,
                detail.grams,
                detail.calories !== null
                  ? {
                      calories: detail.calories,
                      carbs: detail.carbs_g ?? 0,
                      fat: detail.fat_g ?? 0,
                      thumb: detail.thumb,
                    }
                  : undefined,
              );
              toast({ title: `Saved ${detail.label} to your meals` });
            }}
            onEdit={() => setSheet("edit")}
            removeLabel={isToday ? "Remove from today" : `Remove from ${dayName}`}
            onRemove={() => {
              setSheet(null);
              removeProtein(detail.id);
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

/**
 * The day's calories as one big ring with the number inside it. Tapping the number swaps
 * what was eaten for what is left. With no calorie goal the ring stays empty and the number stands alone.
 */
function CalorieRing({ label, calories, goal }: { label: string; calories: number; goal: number | null }) {
  const [showLeft, setShowLeft] = useState(false);
  const whole = (n: number) => n.toLocaleString("en-GB");
  const left = goal === null ? null : goal - calories;
  const leftShown = showLeft && left !== null;
  const share = goal ? Math.min(calories / goal, 1) * 100 : 0;
  const big = leftShown ? Math.abs(left) : calories;
  const small =
    goal === null ? "kcal" : leftShown ? (left >= 0 ? "kcal left" : "kcal over") : `of ${whole(goal)} kcal`;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[224px]">
      <svg viewBox="0 0 312 312" className="absolute inset-0 size-full -rotate-90 overflow-visible" aria-hidden="true">
        <circle cx="156" cy="156" r="146" fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="18" />
        <circle
          cx="156"
          cy="156"
          r="146"
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="18"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${share} 100`}
          className="ring-in transition-[stroke-dasharray,opacity] duration-700 ease-out-quint motion-reduce:transition-none"
          style={{
            opacity: share > 0 ? 1 : 0,
            filter: "drop-shadow(0 0 14px color-mix(in oklab, var(--color-accent) 45%, transparent))",
          }}
        />
      </svg>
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
        className="pressable absolute inset-[8.3%] flex flex-col items-center justify-center rounded-full"
      >
        <span className="text-caption font-medium leading-[18px] text-[#ffb39a]" aria-live="polite">
          {label}
        </span>
        <span key={leftShown ? "left" : "eaten"} className="hero-in mt-1.5 block">
          <RollingNumber
            value={big}
            className={`num block tracking-[-0.02em] ${big >= 10000 ? "text-[3.25rem] leading-[3rem]" : "text-[4.25rem] leading-[3.75rem]"}`}
          />
        </span>
        <span key={small} className="step-in mt-2 text-caption leading-[18px] text-ink-2">
          {small}
        </span>
      </button>
    </div>
  );
}

/** One macro under the ring: what was eaten against its goal, a thin bar, and its name. */
function MacroColumn({
  macro,
  label,
  total,
  goal,
}: {
  macro: "protein" | "carbs" | "fat";
  label: string;
  total: number;
  goal: number | null;
}) {
  return (
    <div className="flex flex-col items-center">
      <p className="num whitespace-nowrap text-[1.875rem] leading-8">
        <RollingNumber value={total} />
        <span className="text-[1rem] font-medium text-ink-2">{goal !== null ? ` / ${goal}` : " g"}</span>
      </p>
      <div className="w-full pt-2.5">
        {goal !== null ? (
          <Bar label={label} total={total} goal={goal} tone={MACRO_TONE[macro].bar} thin />
        ) : (
          <div className="h-1 rounded-full bg-white/10" aria-hidden="true" />
        )}
      </div>
      <p className="flex items-center gap-1.5 pt-[9px] text-caption leading-[18px] text-ink-2">
        {label}
        {goal !== null && goal > 0 && total >= goal ? (
          <Check className={`pop-in size-3.5 ${MACRO_TONE[macro].text}`} strokeWidth={3.5} aria-label="goal reached" />
        ) : null}
      </p>
    </div>
  );
}
