"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Spinner } from "@/components/ui/Button";
import { Flame, PenLine, Plus, Search, Sparkles } from "@/components/ui/icons";
import { Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { useKeyboardInset } from "@/components/ui/Sheet";
import { describeFood, knownFood, recentFoods, SCAN_MESSAGE, type KnownFood } from "@/lib/food";
import { dbPortion, searchFoods, type DbFood } from "@/lib/foodDb";
import { haptic } from "@/lib/haptics";
import { logFloor, useStore } from "@/lib/store";
import { useFoodLogger } from "./FoodLogger";
import { Nutrition, servingsEntry, type NutritionFood } from "./Nutrition";

/** How long the typing has to pause before the database is asked. */
const PAUSE_MS = 350;
const ROW = "pressable flex min-h-[64px] w-full items-center gap-3 rounded-[20px] border border-line bg-fill px-4 py-2.5 text-left";
const ADD = "grid size-9 shrink-0 place-items-center rounded-full bg-fill-strong";

type Found = { query: string; foods: DbFood[]; failed: boolean };

/**
 * Logging food by typing it. What is typed is looked for among the person's own foods and in
 * the shared database of packaged food first, since a label's numbers beat a guess. When
 * neither has it, one button has the meal estimated from the words instead.
 */
export function LogFoodScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const { data, today, addFood, addProtein, addMeal, toast } = useStore();
  const logger = useFoodLogger();
  const keyboard = useKeyboardInset(true);
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [picked, setPicked] = useState<DbFood | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Opened from the Food page, it logs to the day on show there and goes back to it.
  const fromFood = params.get("from") === "food";
  const backHref = fromFood ? "/diet" : "/";
  const asked = params.get("date");
  const date = today && asked && asked < today && asked >= logFloor(today) ? asked : undefined;
  const done = () => router.push(backHref);

  const query = text.trim();
  const lower = query.toLowerCase();

  useEffect(() => {
    if (query.length < 2) return;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      void searchFoods(query, stop.signal).then((result) => {
        if (stop.signal.aborted) return;
        setFound({ query, foods: result.ok ? result.foods : [], failed: !result.ok });
      });
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [query]);

  const recent = data ? recentFoods(data.proteinLogs, 40) : [];
  const saved = (data?.savedMeals ?? []).map((m) => knownFood(m)).filter((f): f is KnownFood => f !== null);
  const seen = new Set<string>();
  const known = [...recent, ...saved].filter((f) => (seen.has(f.key) ? false : (seen.add(f.key), true)));
  const mine = lower ? known.filter((f) => f.name.toLowerCase().includes(lower)).slice(0, 4) : recent.slice(0, 8);
  const current = found && found.query === query ? found : null;
  const searching = query.length >= 2 && !current;

  function logKnown(food: KnownFood) {
    if (food.calories !== null) addFood({ ...food, calories: food.calories }, date);
    else addProtein(food.protein, food.name, date);
    done();
  }

  async function estimate() {
    if (query.length < 2 || busy) return;
    setBusy(true);
    setProblem(null);
    const result = await describeFood(query);
    setBusy(false);
    if (!result.ok) {
      haptic("warning");
      setProblem(
        result.code === "failed" || result.code === "bad_photo" || result.code === "declined"
          ? "That didn't come back. Try again, or add it by hand."
          : `${SCAN_MESSAGE[result.code].title}. You can still add it by hand.`,
      );
    } else if (!result.estimate.isFood) {
      haptic("warning");
      setProblem("That didn't read as food. Try naming what you ate, with amounts if you know them.");
    } else {
      haptic("success");
      logger.review(result.estimate, date, done);
    }
  }

  const portion = picked ? dbPortion(picked) : null;
  const pickedName = picked ? [picked.name, picked.brand].filter(Boolean).join(" · ") : "";
  const nutrition: NutritionFood | null =
    picked && portion
      ? {
          key: picked.code,
          name: pickedName,
          time: null,
          thumb: null,
          serving: { calories: portion.calories, protein: portion.protein, carbs: portion.carbs, fat: portion.fat, facts: { grams: picked.serving?.grams ?? 100 } },
          servings: 1,
          note: `One serving here is ${portion.label}, from the pack's label on Open Food Facts. Change the amount to match what you ate.`,
        }
      : null;

  return (
    <Screen tabbed={false} className="today !px-4 !pb-[168px]">
      <SubHeader title="Log food" backHref={backHref} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
        }}
        className="relative"
      >
        <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input
          className="field !pl-11"
          value={text}
          maxLength={300}
          autoFocus
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
          placeholder="Search a food or describe a meal"
          aria-label="Search a food, or describe a meal"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
        />
      </form>

      {mine.length > 0 ? (
        <section className="space-y-2" aria-label={lower ? "From your foods" : "Recent"}>
          <h2 className="px-1 pt-1 text-headline font-semibold">{lower ? "From your foods" : "Recent"}</h2>
          <ul className="space-y-2">
            {mine.map((food) => (
              <li key={food.key}>
                <button
                  type="button"
                  onClick={() => logKnown(food)}
                  aria-label={`Log ${food.name}, ${
                    food.calories !== null ? `${food.calories} kilocalories` : `${food.protein} grams of protein`
                  }`}
                  className={ROW}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-semibold">{food.name}</span>
                    <span className="num block truncate text-caption text-ink-2">
                      {food.calories !== null
                        ? `${food.calories} kcal · P ${food.protein} · C ${food.carbs} · F ${food.fat} g`
                        : `${food.protein} g protein`}
                    </span>
                  </span>
                  <span className={ADD} aria-hidden="true">
                    <Plus className="size-[18px]" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : !lower ? (
        <p className="px-1 text-callout text-ink-2">
          Search for a food to find its label, or describe a whole meal and have it estimated.
        </p>
      ) : null}

      {query.length >= 2 ? (
        <section className="space-y-2" aria-label="From the database" aria-busy={searching}>
          <h2 className="px-1 pt-1 text-headline font-semibold">From the database</h2>
          {searching ? (
            <div role="status" aria-label="Searching the database" className="space-y-2">
              <Skeleton className="h-[64px] w-full !rounded-[20px]" />
              <Skeleton className="h-[64px] w-full !rounded-[20px]" />
              <Skeleton className="h-[64px] w-full !rounded-[20px]" />
            </div>
          ) : current && current.foods.length > 0 ? (
            <ul className="space-y-2">
              {current.foods.map((food) => {
                const each = dbPortion(food);
                return (
                  <li key={food.code}>
                    <button
                      type="button"
                      onClick={() => {
                        haptic("light");
                        setPicked(food);
                      }}
                      aria-label={`${food.name}${food.brand ? `, ${food.brand}` : ""}: ${Math.round(each.calories)} kilocalories for ${each.label}. Check and log`}
                      className={ROW}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body font-semibold">
                          {food.name}
                          {food.brand ? <span className="font-medium text-ink-2"> · {food.brand}</span> : null}
                        </span>
                        <span className="num flex items-center gap-1.5 truncate text-caption text-ink-2">
                          <Flame className="size-3.5 shrink-0" aria-hidden="true" />
                          {Math.round(each.calories)} kcal · {each.label}
                        </span>
                      </span>
                      <span className={ADD} aria-hidden="true">
                        <Plus className="size-[18px]" />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="pane text-callout text-ink-2" role="status">
              {current?.failed
                ? "The database couldn't be reached. Try again, or have it estimated below."
                : `Nothing in the database for "${query}". Have it estimated below.`}
            </p>
          )}
          {current && current.foods.length > 0 ? (
            <p className="px-1 text-caption text-ink-3">Food data from Open Food Facts.</p>
          ) : null}
        </section>
      ) : null}

      {/* Pinned above the keyboard: the way on when nothing above is the food. */}
      <div
        className="pointer-events-none fixed inset-x-0 z-30 mx-auto w-full max-w-[430px] space-y-2 bg-gradient-to-t from-base from-[70%] to-transparent px-4 pt-8"
        style={{ bottom: keyboard, paddingBottom: keyboard > 0 ? 12 : "calc(env(safe-area-inset-bottom) + 16px)" }}
      >
        {problem ? (
          <p className="pointer-events-auto px-1 text-callout text-ink-2" role="alert">
            {problem}
          </p>
        ) : null}
        <Button
          variant="primary"
          size="lg"
          className="pointer-events-auto w-full"
          disabled={busy || query.length < 2}
          onClick={() => void estimate()}
        >
          {busy ? <Spinner /> : <Sparkles className="size-5" aria-hidden="true" />}
          {busy ? "Estimating" : "Generate with AI"}
        </Button>
        {keyboard > 0 ? null : (
          <Button variant="ghost" className="pointer-events-auto w-full" onClick={() => logger.byHand(date, done)}>
            <PenLine className="size-4" aria-hidden="true" />
            Enter the numbers by hand
          </Button>
        )}
      </div>

      <Nutrition
        food={nutrition}
        title="Check and log"
        onClose={() => setPicked(null)}
        saved={false}
        onSave={(servings) => {
          if (!nutrition) return;
          const meal = servingsEntry(nutrition.name, null, nutrition.serving, servings);
          void addMeal(meal.name, meal.protein, meal);
          toast({ title: `Saved ${meal.name} to your meals` });
        }}
        actions={[]}
        doneLabel="Log food"
        onDone={(servings) => {
          if (!nutrition) return;
          addFood(servingsEntry(nutrition.name, null, nutrition.serving, servings), date);
          setPicked(null);
          done();
        }}
      />
    </Screen>
  );
}
