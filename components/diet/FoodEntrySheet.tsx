"use client";

import { PencilLine, Trash2 } from "@/components/ui/icons";
import { useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { readFacts } from "@/lib/food";
import { useStore } from "@/lib/store";
import { FoodForm } from "./FoodSheet";
import { Nutrition, servingOf, servingsEntry } from "./Nutrition";

/**
 * One food from the log, opened wherever it was tapped: its numbers, with the ways to change
 * the amount, correct it, save it as a meal or take it out. Nothing here leaves the page.
 */
export function FoodEntrySheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data, updateFood, removeProtein, addMeal, toast } = useStore();
  const [editing, setEditing] = useState(false);
  const log = id ? (data?.proteinLogs.find((l) => l.id === id) ?? null) : null;

  const close = () => {
    setEditing(false);
    onClose();
  };

  const food =
    log && !editing
      ? {
          key: log.id,
          name: log.label?.trim() || "Protein",
          time: log.created_at,
          thumb: log.thumb,
          ...servingOf(
            { calories: log.calories, protein: log.grams, carbs: log.carbs_g ?? 0, fat: log.fat_g ?? 0 },
            readFacts(log.facts),
          ),
        }
      : null;

  return (
    <>
      <Nutrition
        food={food}
        title="Logged food"
        onClose={close}
        saved={
          log ? (data?.savedMeals.some((m) => m.name === log.label && m.grams === log.grams && m.calories === log.calories) ?? false) : false
        }
        onSave={(servings) => {
          if (!food) return;
          const meal = servingsEntry(food.name, food.thumb, food.serving, servings);
          void addMeal(meal.name, meal.protein, food.serving.calories === null ? undefined : meal);
          toast({ title: `Saved ${meal.name} to your meals` });
        }}
        actions={
          log
            ? [
                {
                  label: log.calories !== null ? "Edit the numbers" : "Add calories, carbs and fat",
                  icon: PencilLine,
                  onClick: () => setEditing(true),
                },
                {
                  label: "Remove from the log",
                  icon: Trash2,
                  danger: true,
                  onClick: () => {
                    close();
                    removeProtein(log.id);
                  },
                },
              ]
            : []
        }
        onDone={(servings) => {
          // Only a changed amount is worth saving again.
          if (log && food && log.calories !== null && Math.abs(servings - food.servings) > 0.001) {
            updateFood(log.id, servingsEntry(food.name, food.thumb, food.serving, servings));
          }
          close();
        }}
      />

      <Sheet open={editing && Boolean(log)} onClose={close} title="Edit food">
        {editing && log ? (
          <FoodForm
            key={log.id}
            thumb={log.thumb}
            estimate={null}
            initial={{
              name: log.label ?? "",
              calories: log.calories ?? 0,
              protein: log.grams,
              carbs: log.carbs_g ?? 0,
              fat: log.fat_g ?? 0,
              thumb: log.thumb,
            }}
            submitLabel="Save changes"
            onLog={(entry) => {
              updateFood(log.id, entry);
              close();
            }}
          />
        ) : null}
      </Sheet>
    </>
  );
}
