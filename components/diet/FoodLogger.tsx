"use client";

import { PencilLine, Utensils, X } from "@/components/ui/icons";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import {
  canScanLive,
  estimateFacts,
  prepareImage,
  scanFood,
  SCAN_MESSAGE,
  type FoodEstimate,
  type ScanFailure,
} from "@/lib/food";
import { haptic } from "@/lib/haptics";
import { useStore, type FoodEntry } from "@/lib/store";
import { FoodForm } from "./FoodSheet";
import { Nutrition, servingsEntry, type NutritionFood } from "./Nutrition";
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
/** The page that shows a scan's progress in its own list. Everywhere else it has a sheet. */
const FOOD_PAGE = "/diet";

type Logger = {
  /** Opens the camera. What is logged goes on `date`, or today. */
  scan: (date?: string | null) => void;
  choosePhoto: (date?: string | null) => void;
  /** Opens the box for typing a meal, with recent foods under it. */
  describe: (date?: string | null) => void;
  /** A photo is being read. */
  busy: boolean;
  /** An estimate is waiting to be logged or discarded. */
  pending: boolean;
  /** Anything at all is under way, a failed scan included. */
  active: boolean;
};

const LoggerContext = createContext<Logger | null>(null);
const StatusContext = createContext<ReactNode>(null);

export function useFoodLogger() {
  const logger = useContext(LoggerContext);
  if (!logger) throw new Error("useFoodLogger needs a FoodLoggerProvider above it");
  return logger;
}

/** A scan that is still being read, waiting to be logged, or has failed. For the Food page's list. */
export function ScanStatus() {
  return useContext(StatusContext);
}

/**
 * Logging food, from wherever it is asked for: the camera, its result, the box for typing a
 * meal and the form for doing it by hand all open over the page that is showing, and leave
 * it where it was.
 */
export function FoodLoggerProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data, addProtein, addFood, addMeal, toast } = useStore();
  const [sheet, setSheet] = useState<"food" | "nutrition" | "quick" | null>(null);
  // The full-screen camera: live where the page allows one, the wait after any photo, and the
  // photo that stays behind its result.
  const [scanner, setScanner] = useState(false);
  const [scan, setScan] = useState<Scan | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  // The day this food is for. Undefined is today.
  const target = useRef<string | undefined>(undefined);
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
    setSheet((open) => (open === "quick" ? open : null));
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
    addFood(food, target.current);
    closeFood();
    if (scan?.phase === "result" || scan?.phase === "described") dismissScan();
  };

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

  // The estimate on the Nutrition screen, waiting to be logged.
  const estimated = sheet === "nutrition" && (scan?.phase === "result" || scan?.phase === "described") ? scan : null;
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
    : null;
  const mealSaved = (name: string, protein: number, calories: number | null) =>
    (data?.savedMeals ?? []).some((m) => m.name === name && m.grams === protein && m.calories === calories);

  const waitingCard = scan?.phase === "analysing" && !scanner;
  const pendingCard = pending && sheet !== "food" && !landed;
  const errorCard = scan?.phase === "error" && failure !== null && !(noFood && scanner);

  const status = (
    <>
      {waitingCard ? (
        <div className="pane flex items-center gap-3" role="status" aria-label={WORKING}>
          <Thumb src={scan.thumb} />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-body font-semibold">{WORKING}</p>
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <IconButton label="Cancel the scan" onClick={dismissScan} className="border-transparent bg-transparent text-ink-3">
            <X className="size-[18px]" aria-hidden="true" />
          </IconButton>
        </div>
      ) : null}

      {pendingCard ? (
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

      {errorCard && failure ? (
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
    </>
  );

  const logger: Logger = {
    scan: (date) => {
      target.current = date ?? undefined;
      open();
    },
    choosePhoto: (date) => {
      target.current = date ?? undefined;
      choosePhoto();
    },
    describe: (date) => {
      target.current = date ?? undefined;
      setSheet("quick");
    },
    busy,
    pending,
    active: scan !== null,
  };

  // Away from the Food page there is no list for a scan's progress to sit in, so it gets a sheet.
  const statusSheet = pathname !== FOOD_PAGE && sheet === null && (waitingCard || pendingCard || errorCard);

  return (
    <LoggerContext.Provider value={logger}>
      <StatusContext.Provider value={status}>{children}</StatusContext.Provider>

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
      <input ref={libraryRef} type="file" accept="image/*" className="hidden" tabIndex={-1} aria-hidden="true" onChange={onPick} />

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
        title="Check and log"
        onClose={closeFood}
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
        actions={estimated ? [{ label: "Edit the numbers", icon: PencilLine, onClick: () => setSheet("food") }] : []}
        onFix={
          estimated?.phase === "result"
            ? (hint) => {
                setScan({ ...estimated, rescanning: true });
                void analyse(estimated.image, estimated.thumb, hint);
              }
            : undefined
        }
        fixing={estimated?.phase === "result" && estimated.rescanning}
        doneLabel="Log meal"
        onDone={(servings) => {
          if (nutrition) logFood(servingsEntry(nutrition.name, nutrition.thumb, nutrition.serving, servings));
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

      <Sheet open={sheet === "quick" && Boolean(data)} onClose={() => setSheet(null)} title="Add a meal">
        {sheet === "quick" && data ? (
          <QuickAdd
            logs={data.proteinLogs}
            meals={data.savedMeals}
            onPick={(food) => {
              setSheet(null);
              if (food.calories !== null) addFood({ ...food, calories: food.calories }, target.current);
              else addProtein(food.protein, food.name, target.current);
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

      <Sheet open={Boolean(statusSheet)} onClose={dismissScan} title="Food scan">
        {statusSheet ? <div className="space-y-3">{status}</div> : null}
      </Sheet>
    </LoggerContext.Provider>
  );
}

export function Thumb({ src, small = false }: { src: string | null; small?: boolean }) {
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
