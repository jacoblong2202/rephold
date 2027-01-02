/** A packaged food from the shared database (Open Food Facts), with its label's numbers. */
export type DbFood = {
  code: string;
  name: string;
  brand: string | null;
  /** Per 100 g or 100 ml, as printed on the pack. */
  per100: { calories: number; protein: number; carbs: number; fat: number };
  /** The pack's own serving, where it gives one: its size in grams and how it words it. */
  serving: { grams: number; label: string } | null;
};

export type DbSearch = { ok: true; foods: DbFood[] } | { ok: false };

/** The amount a database food is logged by: the pack's serving, or 100 g. */
export function dbPortion(food: DbFood) {
  const share = food.serving ? food.serving.grams / 100 : 1;
  return {
    label: food.serving ? food.serving.label : "100 g",
    calories: food.per100.calories * share,
    protein: food.per100.protein * share,
    carbs: food.per100.carbs * share,
    fat: food.per100.fat * share,
  };
}

/** Looks a typed food up in the database. `signal` drops a search the typing has moved on from. */
export async function searchFoods(query: string, signal?: AbortSignal): Promise<DbSearch> {
  try {
    const response = await fetch(`/api/food-search?q=${encodeURIComponent(query.trim())}`, { signal });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return { ok: false };
    const body = (await response.json()) as { foods?: DbFood[] };
    return Array.isArray(body.foods) ? { ok: true, foods: body.foods } : { ok: false };
  } catch {
    return { ok: false };
  }
}
