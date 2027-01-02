"use client";

import { Bookmark, Flame, HeartPulse, Pencil, Sparkles, Utensils, type IconProps } from "@/components/ui/icons";
import { useRef, useState, type ComponentType } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/dates";
import type { FoodFacts } from "@/lib/food";
import { haptic } from "@/lib/haptics";
import type { Macro } from "@/lib/macros";
import type { FoodEntry } from "@/lib/store";
import { MacroDot } from "./MacroGoals";

/** One serving of a food. Calories are null for an entry logged as protein only. */
export type Serving = {
  calories: number | null;
  protein: number;
  carbs: number;
  fat: number;
  /** Weight, fibre, sugar and sodium for the one serving, where they are known. */
  facts: FoodFacts | null;
};

export type NutritionFood = {
  /** Changes when the food does, so the screen starts over for a new one. */
  key: string;
  name: string;
  /** When it was logged. Now, for one not logged yet. */
  time: string | null;
  thumb: string | null;
  serving: Serving;
  servings: number;
  /** What an estimate found in it. */
  items?: { name: string; portion: string; calories: number }[];
  note?: string;
};

export type NutritionAction = {
  label: string;
  icon: ComponentType<IconProps>;
  danger?: boolean;
  onClick: () => void;
};

const SERVINGS = { min: 0.1, max: 50 };
const tidy = (n: number) => String(Math.round(n * 100) / 100);
const whole = (n: number) => Math.round(n);

/** A serving split back out of an entry as it was logged. */
export function servingOf(
  logged: { calories: number | null; protein: number; carbs: number; fat: number },
  facts: FoodFacts | null,
): { serving: Serving; servings: number } {
  const servings = facts?.servings && facts.servings > 0 ? facts.servings : 1;
  const per = (n: number | undefined) => (n === undefined ? undefined : n / servings);
  const each: FoodFacts = {
    grams: per(facts?.grams),
    fiber: per(facts?.fiber),
    sugar: per(facts?.sugar),
    sodium: per(facts?.sodium),
    health: facts?.health,
  };
  return {
    servings,
    serving: {
      calories: logged.calories === null ? null : logged.calories / servings,
      protein: logged.protein / servings,
      carbs: logged.carbs / servings,
      fat: logged.fat / servings,
      facts: Object.values(each).some((v) => v !== undefined) ? each : null,
    },
  };
}

/** What gets logged for so many servings. */
export function servingsEntry(name: string, thumb: string | null, serving: Serving, servings: number): FoodEntry {
  const times = (n: number | undefined, max: number) => (n === undefined ? undefined : Math.min(max, whole(n * servings)));
  const f = serving.facts;
  return {
    name,
    thumb,
    calories: Math.min(5000, whole((serving.calories ?? 0) * servings)),
    protein: Math.min(500, whole(serving.protein * servings)),
    carbs: Math.min(1000, whole(serving.carbs * servings)),
    fat: Math.min(500, whole(serving.fat * servings)),
    facts: {
      servings,
      ...(f?.grams !== undefined ? { grams: times(f.grams, 20000) } : {}),
      ...(f?.fiber !== undefined ? { fiber: times(f.fiber, 500) } : {}),
      ...(f?.sugar !== undefined ? { sugar: times(f.sugar, 1000) } : {}),
      ...(f?.sodium !== undefined ? { sodium: times(f.sodium, 50000) } : {}),
      ...(f?.health !== undefined ? { health: f.health } : {}),
    },
  };
}

/**
 * One food, in a sheet from the bottom: how much of it, then what that comes to. The same
 * sheet checks an estimate before it is logged and opens a food already in the log.
 * Changing the amount changes every number with it; the button at the bottom keeps the change.
 */
export function Nutrition({
  food,
  title = "Nutrition",
  onClose,
  saved,
  onSave,
  actions,
  onFix,
  fixing = false,
  doneLabel = "Done",
  onDone,
}: {
  /** Null shuts the sheet. */
  food: NutritionFood | null;
  title?: string;
  onClose: () => void;
  /** Already among the saved meals. */
  saved: boolean;
  onSave: (servings: number) => void;
  /** The other things to do with it, listed under the main button. */
  actions: NutritionAction[];
  /** Runs the estimate again with a detail added. Only for a photo. */
  onFix?: (hint: string) => void;
  fixing?: boolean;
  doneLabel?: string;
  onDone: (servings: number) => void;
}) {
  return (
    <Sheet open={food !== null} onClose={onClose} title={title}>
      {food ? (
        <Body
          key={food.key}
          food={food}
          saved={saved}
          onSave={onSave}
          actions={actions}
          onFix={onFix}
          fixing={fixing}
          doneLabel={doneLabel}
          onDone={onDone}
        />
      ) : null}
    </Sheet>
  );
}

type Measure = "serving" | "grams";

function Body({
  food,
  saved,
  onSave,
  actions,
  onFix,
  fixing,
  doneLabel,
  onDone,
}: {
  food: NutritionFood;
  saved: boolean;
  onSave: (servings: number) => void;
  actions: NutritionAction[];
  onFix?: (hint: string) => void;
  fixing: boolean;
  doneLabel: string;
  onDone: (servings: number) => void;
}) {
  const { serving } = food;
  const facts = serving.facts;
  const gramsEach = facts?.grams && facts.grams > 0 ? facts.grams : null;
  const [servings, setServings] = useState(food.servings);
  const [measure, setMeasure] = useState<Measure>("serving");
  const [fix, setFix] = useState(false);
  const [hint, setHint] = useState("");

  const amount = (n: number | null | undefined) => whole((n ?? 0) * servings);
  const full = serving.calories !== null;
  const extras = facts && (facts.fiber !== undefined || facts.sugar !== undefined || facts.sodium !== undefined);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        {food.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- a tiny data URL made on the device
          <img src={food.thumb} alt="" className="size-16 shrink-0 rounded-tile object-cover" />
        ) : (
          <span className="grid size-16 shrink-0 place-items-center rounded-tile bg-fill text-ink-2">
            <Utensils className="size-6" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-headline font-semibold [overflow-wrap:anywhere]">{food.name}</p>
          <p className="num text-callout text-ink-2">{food.time ? `Logged at ${formatTime(food.time)}` : "Not logged yet"}</p>
        </div>
        <button
          type="button"
          aria-label={saved ? "Saved to your meals" : "Save to your meals"}
          aria-pressed={saved}
          disabled={saved}
          onClick={() => {
            haptic("success");
            onSave(servings);
          }}
          className="pressable grid size-11 shrink-0 place-items-center rounded-full bg-fill"
        >
          <Bookmark className={cn("size-5", saved && "fill-[var(--color-signal)] text-[var(--color-signal)]")} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      {full ? (
        <div className="flex items-center justify-between gap-3 rounded-tile border border-line bg-fill p-3">
          <div className="min-w-0 space-y-2">
            <p className="text-caption font-medium text-ink-2">{measure === "grams" ? "Weight in grams" : "Number of servings"}</p>
            {gramsEach ? (
              <div className="flex gap-1.5" role="radiogroup" aria-label="Measure in">
                {(
                  [
                    ["serving", "Serving"],
                    ["grams", "Grams"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={measure === value}
                    onClick={() => {
                      haptic("selection");
                      setMeasure(value);
                    }}
                    className={cn(
                      "pressable h-9 rounded-full px-3.5 text-caption font-semibold transition-colors",
                      measure === value ? "bg-cta text-on-cta" : "bg-fill-strong text-ink",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <Amount
            key={measure}
            label={measure === "grams" ? "Weight in grams" : "Number of servings"}
            value={measure === "grams" && gramsEach ? gramsEach * servings : servings}
            whole={measure === "grams"}
            onChange={(n) => {
              const next = measure === "grams" && gramsEach ? n / gramsEach : n;
              setServings(Math.min(SERVINGS.max, Math.max(SERVINGS.min, Math.round(next * 100) / 100)));
            }}
          />
        </div>
      ) : null}

      {full ? (
        <div className="space-y-2">
          <Fact label="Calories" value={amount(serving.calories)} unit="kcal" icon={Flame} big />
          <div className="grid grid-cols-3 gap-2">
            <Fact label="Protein" value={amount(serving.protein)} unit="g" macro="protein" />
            <Fact label="Carbs" value={amount(serving.carbs)} unit="g" macro="carbs" />
            <Fact label="Fat" value={amount(serving.fat)} unit="g" macro="fat" />
          </div>
          {extras ? (
            <div className="grid grid-cols-3 gap-2">
              <Fact label="Fibre" value={facts?.fiber !== undefined ? amount(facts.fiber) : null} unit="g" />
              <Fact label="Sugar" value={facts?.sugar !== undefined ? amount(facts.sugar) : null} unit="g" />
              <Fact label="Sodium" value={facts?.sodium !== undefined ? amount(facts.sodium) : null} unit="mg" />
            </div>
          ) : null}
          {facts?.health !== undefined ? <Health score={Math.round(facts.health)} /> : null}
          {!extras && facts?.health === undefined ? (
            <p className="px-1 text-caption text-ink-2">
              Fibre, sugar, sodium and a health score come with meals estimated from a photo or a description.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-2">
          <Fact label="Protein" value={amount(serving.protein)} unit="g" macro="protein" big />
          <p className="px-1 text-caption text-ink-2">Logged as protein only, so it has no calories, carbs or fat.</p>
        </div>
      )}

      {food.items && food.items.length > 1 ? (
        <div className="rounded-tile border border-line bg-fill px-4 py-1">
          <ul className="divide-y divide-line">
            {food.items.map((item, i) => (
              <li key={i} className="flex items-baseline gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-callout font-medium">{item.name}</span>
                  <span className="block truncate text-caption text-ink-2">{item.portion}</span>
                </span>
                <span className="num shrink-0 text-callout font-semibold text-ink-2">{whole(item.calories * servings)} kcal</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {food.note ? <p className="px-1 text-caption text-ink-2">{food.note}</p> : null}

      {fix && onFix ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (hint.trim() && !fixing) onFix(hint);
          }}
        >
          <input
            className="field min-w-0 flex-1"
            maxLength={200}
            placeholder="What's off? e.g. fried in butter"
            aria-label="A detail to improve the estimate"
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            enterKeyHint="go"
            autoFocus
          />
          <Button type="submit" size="sm" className="shrink-0" disabled={hint.trim() === ""} loading={fixing}>
            Re-estimate
          </Button>
        </form>
      ) : null}

      <div className="space-y-2">
        <Button variant="primary" size="lg" className="w-full" disabled={fixing} onClick={() => onDone(servings)}>
          {doneLabel}
        </Button>
        {onFix && !fix ? (
          <Button className="w-full" onClick={() => setFix(true)}>
            <Sparkles className="size-4" aria-hidden="true" />
            Fix the estimate
          </Button>
        ) : null}
        {actions.map((action) => (
          <Button
            key={action.label}
            variant={action.danger ? "ghost" : undefined}
            className={cn("w-full", action.danger && "text-danger")}
            onClick={action.onClick}
          >
            <action.icon className="size-4" aria-hidden="true" />
            {action.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

function Fact({
  label,
  value,
  unit,
  macro,
  icon: Icon,
  big = false,
}: {
  label: string;
  /** Null when it was never recorded. */
  value: number | null;
  unit: string;
  macro?: Macro;
  icon?: ComponentType<IconProps>;
  big?: boolean;
}) {
  return (
    <div className="space-y-1 rounded-tile border border-line bg-fill p-3">
      <p className="flex items-center gap-1.5 text-caption font-medium text-ink-2">
        {macro ? <MacroDot macro={macro} /> : null}
        {Icon ? <Icon className="size-3.5" aria-hidden="true" /> : null}
        {label}
      </p>
      <p className="flex items-baseline gap-1">
        <span className={cn("num font-bold", big ? "text-title1" : "text-title2")}>{value ?? "–"}</span>
        {value !== null ? <span className="text-callout font-medium text-ink-2">{unit}</span> : null}
      </p>
    </div>
  );
}

/** The estimate's 1 to 10 for how well the meal serves someone eating for health. */
function Health({ score }: { score: number }) {
  const tone = score >= 7 ? "bg-habit" : score >= 4 ? "bg-carbs" : "bg-danger";
  return (
    <div className="space-y-2.5 rounded-tile border border-line bg-fill p-3">
      <p className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-caption font-medium text-ink-2">
          <HeartPulse className="size-3.5" aria-hidden="true" />
          Health score
        </span>
        <span className="num text-headline font-bold">
          {score}
          <span className="text-callout font-medium text-ink-2">/10</span>
        </span>
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-fill-strong" role="img" aria-label={`Health score ${score} out of 10`}>
        <div className={cn("h-full rounded-full", tone)} style={{ width: `${score * 10}%` }} />
      </div>
    </div>
  );
}

/** The amount, in a box with a pencil. Tapping it turns it into a field. */
function Amount({
  label,
  value,
  whole: asWhole,
  onChange,
}: {
  label: string;
  value: number;
  whole: boolean;
  onChange: (n: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const shown = asWhole ? String(Math.round(value)) : tidy(value);

  const commit = () => {
    if (text === null) return;
    const n = Number(text.replace(",", "."));
    if (text.trim() !== "" && Number.isFinite(n) && n > 0) onChange(n);
    setText(null);
  };

  return (
    <label className="flex h-12 w-28 shrink-0 cursor-text items-center justify-center gap-2 rounded-[16px] border border-line-strong px-3 focus-within:border-accent">
      <span className="num text-body font-semibold">
        <input
          ref={input}
          className="w-12 bg-transparent p-0 text-right focus:outline-none"
          inputMode="decimal"
          aria-label={label}
          value={text ?? shown}
          onFocus={(e) => {
            setText(shown);
            e.currentTarget.select();
          }}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") input.current?.blur();
          }}
          enterKeyHint="done"
        />
      </span>
      <Pencil className="size-4 shrink-0 text-ink-2" aria-hidden="true" />
    </label>
  );
}
