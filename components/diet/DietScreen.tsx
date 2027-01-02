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
} from "@/components/ui/icons";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { ErrorState, Screen, Skeleton, SubHeader } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { addDays, formatLong, formatTime, weekDates, WEEKDAY_LETTER, WEEKDAY_LONG, weekdayOf } from "@/lib/dates";
import { computeDay } from "@/lib/day";
import { readFacts, recentFoods } from "@/lib/food";
import { haptic } from "@/lib/haptics";
import { logFloor, useStore } from "@/lib/store";
import { ScanStatus, Thumb, useFoodLogger } from "./FoodLogger";
import { FoodForm } from "./FoodSheet";
import { Nutrition, servingOf, servingsEntry, type NutritionFood } from "./Nutrition";
import { Gauge, MacroTile } from "@/components/today/cards";
import { GoalsSheet, goalsSet } from "./MacroGoals";

/** Room for a workout or run in progress, which floats at the foot of the page. */
const SCREEN = "today !px-4 pb-[calc(var(--float-bottom)+104px)]";

/**
 * Food, a day at a time: what was eaten against the goals, the day's log, and the meals
 * worth logging again. Opened from Home's food cards. Logging itself belongs to the
 * food logger, which this page shares with the plus button.
 */
export function DietScreen() {
  const { status, data, day, today, reload, addProtein, addFood, updateFood, removeProtein, addMeal, deleteMeal, toast } =
    useStore();
  const logger = useFoodLogger();
  const [sheet, setSheet] = useState<"meal" | "detail" | "edit" | null>(null);
  // The day on show. Null is today, so the page follows midnight on its own.
  const [viewDate, setViewDate] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editingMeals, setEditingMeals] = useState(false);
  const [goals, setGoals] = useState(false);
  const [allAgain, setAllAgain] = useState(false);


  if (status === "error") {
    return (
      <Screen tabbed={false} className={SCREEN}>
        <SubHeader title="Food" backHref="/" />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }

  if (status === "loading" || !data || !day || !today) {
    return (
      <Screen tabbed={false} className={SCREEN}>
        <SubHeader title="Food" backHref="/" />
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
  const detail = detailId ? (logs.find((l) => l.id === detailId) ?? null) : null;

  // The food from the log that is open on the Nutrition screen.
  const viewing = sheet === "detail" ? detail : null;
  const nutrition: NutritionFood | null = viewing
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
    <Screen tabbed={false} className={SCREEN}>
      <SubHeader
        title="Food"
        backHref="/"
        trailing={
          <>
            <IconButton label={goalsSet(data.profile) ? "Goals" : "Set goals"} onClick={() => setGoals(true)}>
              <Target className="size-[21px]" strokeWidth={1.9} aria-hidden="true" />
            </IconButton>
            <IconButton label="Food progress" href="/progress?open=food">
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
          <Button variant="primary" size="md" className="flex-1 !px-4 !shadow-none" onClick={() => logger.scan(viewDate)} disabled={logger.busy}>
            <Camera className="size-5" strokeWidth={1.8} aria-hidden="true" />
            Scan food
          </Button>
          <IconButton label="Choose photo" onClick={() => logger.choosePhoto(viewDate)} disabled={logger.busy} className="!size-[52px] disabled:opacity-40">
            <ImagePlus className="size-5" strokeWidth={1.8} aria-hidden="true" />
          </IconButton>
          <IconButton
            label="Search or describe a meal"
            href={`/diet/log?from=food${viewDate ? `&date=${viewDate}` : ""}`}
            disabled={logger.pending}
            className="!size-[52px] disabled:opacity-40"
          >
            <PencilLine className="size-5" strokeWidth={1.8} aria-hidden="true" />
          </IconButton>
        </div>
      </section>

      <h2 className="eyebrow px-1 pt-3">{isToday ? "Today's log" : `${dayName}'s log`}</h2>

      <ScanStatus />

      {logs.length === 0 ? (
        logger.active ? null : (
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

      <Nutrition
        food={nutrition}
        title="Logged food"
        onClose={() => setSheet(null)}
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
          viewing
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
        doneLabel="Done"
        onDone={(servings) => {
          if (!nutrition) return;
          if (viewing) {
            // Only a changed amount is worth saving again.
            if (viewing.calories !== null && Math.abs(servings - nutrition.servings) > 0.001) {
              updateFood(viewing.id, servingsEntry(nutrition.name, nutrition.thumb, nutrition.serving, servings));
            }
            setSheet(null);
          }
        }}
      />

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
