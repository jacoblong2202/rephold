"use client";

import { RollingNumber } from "@/components/ui/motion";
import { motion } from "framer-motion";
import { Check } from "@/components/ui/icons";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import type { DayInfo } from "@/lib/day";
import type { Row } from "@/lib/database.types";
import { MACRO_TONE, type Macro } from "@/lib/macros";
import { useStore } from "@/lib/store";

type Profile = Row<"profiles">;

/** Starting points offered the first time goals are opened. Nothing is saved until Save. */
const STARTING = { calories: 2200, carbs: 250, fat: 70 } as const;
const RANGE = {
  calories: { min: 800, max: 8000 },
  protein: { min: 40, max: 300 },
  carbs: { min: 0, max: 1000 },
  fat: { min: 0, max: 400 },
} as const;
type Key = keyof typeof RANGE;

const whole = (n: number) => n.toLocaleString("en-GB");

export function Bar({
  label,
  total,
  goal,
  tone = "bg-accent",
  thin = false,
  height,
}: {
  label: string;
  total: number;
  goal: number;
  tone?: string;
  thin?: boolean;
  /** A height class of its own, where neither of the two usual ones fits. */
  height?: string;
}) {
  const pct = Math.min(total / Math.max(goal, 1), 1) * 100;
  return (
    <div
      className={cn("overflow-hidden rounded-full bg-white/10", height ?? (thin ? "h-1" : "h-2.5"))}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={goal}
      aria-valuenow={Math.min(total, goal)}
      aria-valuetext={`${total} of ${goal}`}
    >
      <motion.div
        className={cn("fill-in h-full rounded-full", tone)}
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  );
}

/** The small dot that ties a label to its macro colour. */
export function MacroDot({ macro }: { macro: Macro }) {
  return <span className={cn("size-2 shrink-0 rounded-full", MACRO_TONE[macro].bar)} aria-hidden="true" />;
}

function Tile({ macro, label, total, goal }: { macro: Macro; label: string; total: number; goal: number | null }) {
  const tone = MACRO_TONE[macro];
  return (
    <div className={cn("space-y-2 rounded-tile border p-3", tone.tile)}>
      <p className="flex items-center gap-1.5 text-caption font-medium text-ink-2">
        <MacroDot macro={macro} />
        <span className="flex-1">{label}</span>
        {goal !== null && goal > 0 && total >= goal ? (
          <Check className={cn("pop-in size-3.5", tone.text)} strokeWidth={3.5} aria-label="goal reached" />
        ) : null}
      </p>
      <p className="flex items-baseline gap-1">
        <RollingNumber value={total} className="num text-title2 font-bold" />
        <span className="text-caption text-ink-2">g</span>
      </p>
      {goal !== null ? (
        <>
          <Bar label={label} total={total} goal={goal} tone={tone.bar} thin />
          <p className="num text-caption text-ink-2">of {goal} g</p>
        </>
      ) : (
        <p className="text-caption text-ink-3">No goal</p>
      )}
    </div>
  );
}

/** Today's calories and macros against the person's goals. Shared by Today and Diet. */
export function MacroGoals({ day, profile, big = false }: { day: DayInfo; profile: Profile; big?: boolean }) {
  const goal = profile.calorie_target;
  const left = goal === null ? null : goal - day.calories;
  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <p className="flex items-baseline gap-1.5">
          <RollingNumber value={day.calories} className={cn("num font-bold", big ? "text-display" : "text-title1")} />
          <span className="text-callout font-medium text-ink-2">
            {goal === null ? "kcal" : `/ ${whole(goal)} kcal`}
          </span>
        </p>
        {left !== null ? (
          <p className="num pb-1 text-callout text-ink-2">
            {left > 0 ? (
              <>
                <RollingNumber value={left} /> to go
              </>
            ) : (
              "Goal reached"
            )}
          </p>
        ) : null}
      </div>
      {goal !== null ? <Bar label="Calories" total={day.calories} goal={goal} /> : null}
      <div className="grid grid-cols-3 gap-2">
        <Tile macro="protein" label="Protein" total={day.proteinTotal} goal={day.proteinTarget} />
        <Tile macro="carbs" label="Carbs" total={day.carbs} goal={profile.carbs_target_g} />
        <Tile macro="fat" label="Fat" total={day.fat} goal={profile.fat_target_g} />
      </div>
    </div>
  );
}

export const goalsSet = (profile: Profile) =>
  profile.calorie_target !== null && profile.carbs_target_g !== null && profile.fat_target_g !== null;

export function GoalsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data } = useStore();
  return (
    <Sheet open={open} onClose={onClose} title="Daily goals">
      {open && data ? <GoalsForm profile={data.profile} onDone={onClose} /> : null}
    </Sheet>
  );
}

function GoalsForm({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const { updateProfile } = useStore();
  const fresh = !goalsSet(profile);
  const [text, setText] = useState<Record<Key, string>>({
    calories: String(profile.calorie_target ?? STARTING.calories),
    protein: String(profile.protein_target_g),
    carbs: String(profile.carbs_target_g ?? STARTING.carbs),
    fat: String(profile.fat_target_g ?? STARTING.fat),
  });
  const [tried, setTried] = useState(false);

  const read = (key: Key) => {
    const raw = text[key].trim();
    if (raw === "") return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= RANGE[key].min && n <= RANGE[key].max ? n : NaN;
  };
  const values = { calories: read("calories"), protein: read("protein"), carbs: read("carbs"), fat: read("fat") };
  const bad = (key: Key) => Number.isNaN(values[key]) || (key === "protein" && values.protein === null);
  const valid = !(["calories", "protein", "carbs", "fat"] as Key[]).some(bad);
  const sum =
    values.protein !== null && values.carbs !== null && values.fat !== null && valid
      ? values.protein * 4 + values.carbs * 4 + values.fat * 9
      : null;

  const field = (key: Key, label: string, unit: string, bigger = false) => (
    <label
      className={cn(
        "block space-y-1 rounded-tile border bg-fill p-3 focus-within:border-accent",
        tried && bad(key) ? "border-danger" : "border-line",
      )}
    >
      <span className="flex items-center gap-1.5 text-caption font-medium text-ink-2">
        {key !== "calories" ? <MacroDot macro={key} /> : null}
        {label}
      </span>
      {/* Inputs inherit their font, so the numeral style sits on this wrapper. */}
      <span className={cn("num flex items-baseline gap-1 font-bold", bigger ? "text-title1" : "text-title2")}>
        <input
          className="w-full min-w-0 bg-transparent p-0 placeholder:text-ink-3 focus:outline-none"
          inputMode="numeric"
          placeholder={key === "protein" ? "140" : "None"}
          value={text[key]}
          aria-label={`${label} goal in ${unit === "kcal" ? "kilocalories" : "grams"} a day`}
          aria-invalid={tried && bad(key)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setText((t) => ({ ...t, [key]: e.target.value }))}
        />
        <span className="shrink-0 font-sans text-callout font-medium tracking-normal text-ink-2" aria-hidden="true">
          {unit}
        </span>
      </span>
    </label>
  );

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!valid || values.protein === null) return;
        void updateProfile({
          calorie_target: values.calories,
          protein_target_g: values.protein,
          carbs_target_g: values.carbs,
          fat_target_g: values.fat,
        });
        onDone();
      }}
    >
      {field("calories", "Calories", "kcal", true)}
      <div className="-mt-2 grid grid-cols-3 gap-2">
        {field("protein", "Protein", "g")}
        {field("carbs", "Carbs", "g")}
        {field("fat", "Fat", "g")}
      </div>

      {tried && !valid ? (
        <p role="alert" className="px-1 text-callout text-danger">
          {bad("protein")
            ? "Protein needs a goal between 40 and 300 g."
            : bad("calories")
              ? "Calories can be 800 to 8,000, or empty for no goal."
              : "Carbs can be up to 1,000 g and fat up to 400 g, or empty for no goal."}
        </p>
      ) : (
        <p className="px-1 text-callout text-ink-2">
          {sum !== null ? (
            <>
              These macros add up to <span className="num font-semibold text-ink">{whole(sum)} kcal</span>.{" "}
            </>
          ) : null}
          {fresh ? "The numbers here are a starting point, not advice. Set what suits you." : null} Leave calories,
          carbs or fat empty for no goal. Hitting protein is what counts towards your day.
        </p>
      )}

      <Button type="submit" variant="primary" size="lg" className="w-full">
        Save goals
      </Button>
    </form>
  );
}
