import type { DbFood } from "@/lib/foodDb";
import { createClient } from "@/utils/supabase/server";

/**
 * Looks a typed food up in Open Food Facts, the open database of packaged food. It costs
 * nothing, so it is tried before anything is estimated. Its search reads product names, not
 * brands, so a brand has to be asked for by name: the first and last words typed are each
 * tried as one ("tesco chickpeas", "chickpeas tesco"). Foods sold in the UK are asked for
 * on their own as well, and everything that comes back is put in one list, best match first.
 */
const FIELDS = "code,product_name,product_name_en,brands,nutriments,serving_size,serving_quantity";
const SEARCH = "https://search.openfoodfacts.org/search";
const UK = 'countries:"en:united-kingdom"';
const AGENT = "food-log-web/1.0";
const GIVE_UP_MS = 5000;
const SHOWN = 25;
const MAX_QUERY = 80;

type Product = {
  code?: unknown;
  product_name?: unknown;
  product_name_en?: unknown;
  brands?: unknown;
  nutriments?: Record<string, unknown> | null;
  serving_size?: unknown;
  serving_quantity?: unknown;
};

// Answers kept for a while, so the same search from the next keystroke or the next person is not asked twice.
const KEPT_MS = 10 * 60 * 1000;
const kept = new Map<string, { at: number; foods: DbFood[] }>();

async function ask(q: string): Promise<Product[]> {
  const url = `${SEARCH}?q=${encodeURIComponent(q)}&page_size=${SHOWN}&langs=en&fields=${FIELDS}`;
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": AGENT },
      signal: AbortSignal.timeout(GIVE_UP_MS),
      cache: "no-store",
    });
    if (!response.ok) return [];
    const body = (await response.json()) as { hits?: unknown };
    return Array.isArray(body.hits) ? (body.hits as Product[]) : [];
  } catch {
    return [];
  }
}

/** A brand is stored as it was typed in, so it is asked for in the ways people write one. */
function brandIs(word: string) {
  const title = word.charAt(0).toUpperCase() + word.slice(1);
  return `(${[...new Set([word, title, word.toUpperCase()])].map((b) => `brands:"xx:${b}"`).join(" OR ")})`;
}

const num = (value: unknown) => {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
};
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
/** Brands come as "Tesco, Tesco Finest" from one search and as ["xx:Tesco"] from the other. */
const brandOf = (value: unknown) => {
  const first = Array.isArray(value) ? value[0] : text(value).split(",")[0];
  return text(first).replace(/^[a-z]{2}:/, "").replace(/-/g, " ").trim() || null;
};
const round = (n: number) => Math.round(n * 10) / 10;
/** People type labels in as SHOUTING or all lower case. Those are set in ordinary capitals; anything mixed is left alone. */
const tidy = (value: string) =>
  value === value.toUpperCase() || value === value.toLowerCase()
    ? value.toLowerCase().replace(/(^|[\s(&/-])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase())
    : value;
/** "400.0g" and "125 grams" read as "400 g"; "1 serving (120 g)" is kept as the pack words it. */
const portion = (label: string, grams: number) =>
  /^[\d.,]+\s*(g|gr|grams?|ml)?$/i.test(label) ? `${Math.round(grams)} ${/ml$/i.test(label) ? "ml" : "g"}` : label.slice(0, 40);

function read(product: Product): DbFood | null {
  const name = text(product.product_name_en) || text(product.product_name);
  const n = product.nutriments ?? {};
  const calories = num(n["energy-kcal_100g"]);
  const code = text(product.code);
  // A pack with no calories on record is no use for logging.
  if (!name || !code || calories === null || calories > 950) return null;
  const grams = num(product.serving_quantity);
  const label = text(product.serving_size);
  return {
    code,
    name: tidy(name.slice(0, 80)),
    brand: tidy(brandOf(product.brands)?.slice(0, 40) ?? "") || null,
    per100: {
      calories: round(calories),
      protein: round(Math.min(100, num(n.proteins_100g) ?? 0)),
      carbs: round(Math.min(100, num(n.carbohydrates_100g) ?? 0)),
      fat: round(Math.min(100, num(n.fat_100g) ?? 0)),
    },
    serving: grams && grams >= 1 && grams <= 2000 && label ? { grams, label: portion(label, grams) } : null,
  };
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return Response.json({ error: "signed_out" }, { status: 401 });

  // Letters, numbers and spaces only: the rest would be read as search syntax.
  const query = (new URL(request.url).searchParams.get("q") ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .slice(0, MAX_QUERY);
  if (query.length < 2) return Response.json({ foods: [] });

  const before = kept.get(query);
  if (before && Date.now() - before.at < KEPT_MS) return Response.json({ foods: before.foods });

  const words = query.split(" ");
  const first = words[0];
  const last = words[words.length - 1];
  const asks =
    words.length === 1
      ? [brandIs(first), `${query} ${UK}`, query]
      : [
          `${words.slice(1).join(" ")} AND ${brandIs(first)}`,
          `${words.slice(0, -1).join(" ")} AND ${brandIs(last)}`,
          `${query} ${UK}`,
          query,
        ];
  const answers = await Promise.all(asks.map(ask));

  const seen = new Set<string>();
  const foods = answers
    .flat()
    .map(read)
    .filter((food): food is DbFood => food !== null)
    .filter((food) => {
      const key = `${food.name.toLowerCase()}|${food.brand?.toLowerCase() ?? ""}|${food.per100.calories}`;
      if (seen.has(food.code) || seen.has(key)) return false;
      seen.add(food.code);
      seen.add(key);
      return true;
    })
    .map((food, i) => {
      const hay = `${food.name} ${food.brand ?? ""}`.toLowerCase();
      const hits = words.filter((word) => hay.includes(word)).length;
      // Every typed word found comes first; after that, the order they were asked for in.
      return { food, score: (hits === words.length ? 1000 : hits * 100) - i };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, SHOWN)
    .map(({ food }) => food);

  // Nothing found may only mean the database was slow, so it is asked again next time.
  if (foods.length > 0) {
    if (kept.size > 500) kept.clear();
    kept.set(query, { at: Date.now(), foods });
  }
  return Response.json({ foods });
}
