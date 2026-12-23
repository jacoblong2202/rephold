"use client";

import { Bookmark, Check, Pencil, Trash2, Utensils } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatTime } from "@/lib/dates";
import type { Macro } from "@/lib/macros";
import { MacroDot } from "./MacroGoals";

/** One entry from today's log. Typed loosely so it doesn't depend on the table types. */
export type LoggedFood = {
  id: string;
  label: string | null;
  grams: number;
  calories: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  thumb: string | null;
  created_at: string;
};

/**
 * The numbers behind one logged food, with the two things you might do with it:
 * keep it as a saved meal for one-tap logging, or take it out of the log.
 */
export function LogDetail({
  log,
  saved,
  onSave,
  onEdit,
  removeLabel = "Remove from today",
  onRemove,
}: {
  log: LoggedFood;
  /** True once a saved meal with this name and these numbers exists. */
  saved: boolean;
  onSave: () => void;
  /** Opens the numbers for correcting. */
  onEdit: () => void;
  removeLabel?: string;
  onRemove: () => void;
}) {
  const full = log.calories !== null;

  const tile = (label: string, value: number, unit: string, macro?: Macro, big = false) => (
    <div className="space-y-1 rounded-tile border border-line bg-fill p-3">
      <p className="flex items-center gap-1.5 text-caption font-medium text-ink-2">
        {macro ? <MacroDot macro={macro} /> : null}
        {label}
      </p>
      <p className="flex items-baseline gap-1">
        <span className={`num font-bold ${big ? "text-title1" : "text-title2"}`}>{value}</span>
        <span className="text-callout font-medium text-ink-2">{unit}</span>
      </p>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        {log.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- a tiny data URL made on the device
          <img src={log.thumb} alt="" className="size-16 shrink-0 rounded-tile object-cover" />
        ) : (
          <span className="grid size-16 shrink-0 place-items-center rounded-tile bg-fill text-ink-2">
            <Utensils className="size-6" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-headline font-semibold">{log.label ?? "Protein"}</p>
          <p className="num text-callout text-ink-2">Logged at {formatTime(log.created_at)}</p>
        </div>
      </div>

      {full ? (
        <div className="space-y-2">
          {tile("Calories", log.calories ?? 0, "kcal", undefined, true)}
          <div className="grid grid-cols-3 gap-2">
            {tile("Protein", log.grams, "g", "protein")}
            {tile("Carbs", log.carbs_g ?? 0, "g", "carbs")}
            {tile("Fat", log.fat_g ?? 0, "g", "fat")}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {tile("Protein", log.grams, "g", "protein", true)}
          <p className="px-1 text-caption text-ink-2">Logged as protein only, so it has no calories, carbs or fat.</p>
        </div>
      )}

      <div className="space-y-2">
        {log.label ? (
          <Button variant="primary" size="lg" className="w-full" onClick={onSave} disabled={saved}>
            {saved ? (
              <Check className="size-5" aria-hidden="true" />
            ) : (
              <Bookmark className="size-5" aria-hidden="true" />
            )}
            {saved ? "Saved to your meals" : "Save as a meal"}
          </Button>
        ) : null}
        {log.label && !saved ? (
          <p className="px-1 text-center text-caption text-ink-2">Saved meals log again with one tap.</p>
        ) : null}
        <Button className="w-full" onClick={onEdit}>
          <Pencil className="size-4" aria-hidden="true" />
          {full ? "Edit the numbers" : "Add calories, carbs and fat"}
        </Button>
        <Button variant="ghost" className="w-full text-danger" onClick={onRemove}>
          <Trash2 className="size-[18px]" aria-hidden="true" />
          {removeLabel}
        </Button>
      </div>
    </div>
  );
}
