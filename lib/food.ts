import { scanConsent } from "./scanConsent";

/** What the food scan returns: one serving of everything in the photo. */
export type FoodEstimate = {
  isFood: boolean;
  name: string;
  portion: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Weight of it all in grams, then fibre and sugar in grams and sodium in milligrams. */
  grams: number;
  fiber: number;
  sugar: number;
  sodium: number;
  /** 1 to 10: how well the meal serves someone eating for health. */
  health: number;
  items: { name: string; portion: string; calories: number }[];
  confidence: "low" | "medium" | "high";
  note: string;
};

/**
 * What is known about a logged food beyond its calories and macros. Every number is for the
 * entry as it was logged, all its servings together, so changing the servings scales them too.
 */
export type FoodFacts = {
  servings?: number;
  /** Weight in grams. */
  grams?: number;
  fiber?: number;
  sugar?: number;
  /** In milligrams. */
  sodium?: number;
  /** 1 to 10, and the one number here that doesn't grow with the servings. */
  health?: number;
};

const FACT_LIMIT: Record<keyof FoodFacts, number> = { servings: 50, grams: 20000, fiber: 500, sugar: 1000, sodium: 50000, health: 10 };

/** The facts stored with a food, checked, or null when there are none. */
export function readFacts(value: unknown): FoodFacts | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const facts: FoodFacts = {};
  for (const key of Object.keys(FACT_LIMIT) as (keyof FoodFacts)[]) {
    const n = (value as Record<string, unknown>)[key];
    if (typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= FACT_LIMIT[key]) facts[key] = n;
  }
  return Object.keys(facts).length > 0 ? facts : null;
}

/** An estimate's own facts, for one serving. */
export const estimateFacts = (estimate: FoodEstimate): FoodFacts | null =>
  readFacts({ grams: estimate.grams || undefined, fiber: estimate.fiber, sugar: estimate.sugar, sodium: estimate.sodium, health: estimate.health || undefined });

export type ScanFailure =
  | "signed_out"
  | "no_consent"
  | "not_configured"
  | "too_fast"
  | "daily_limit"
  | "monthly_limit"
  | "busy"
  | "bad_photo"
  | "declined"
  | "offline"
  | "slow"
  | "no_food"
  | "failed";

export type ScanResult = { ok: true; estimate: FoodEstimate } | { ok: false; code: ScanFailure };

/** A live viewfinder needs a secure page; over plain http the app falls back to the phone's own camera. */
export const canScanLive = () =>
  typeof window !== "undefined" && window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia);

/** Longest side of the photo sent for analysis. Plenty to read a plate, or the label on a pack. */
const SEND_SIZE = 1280;
const THUMB_SIZE = 128;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable image"));
    };
    img.src = url;
  });
}

/** A profile photo cut to a small square, about 10 KB, to keep in the profile itself. */
export async function prepareAvatar(file: File): Promise<string> {
  const img = await loadImage(file);
  const { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h) throw new Error("unreadable image");
  const side = Math.min(w, h);
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 192;
  canvas.getContext("2d")!.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 192, 192);
  return canvas.toDataURL("image/jpeg", 0.8);
}

/**
 * Shrinks a camera photo to what the scan needs, and cuts a small square thumbnail
 * to keep with the log. Phone photos are several megabytes; this is a few hundred KB.
 */
export async function prepareImage(file: File): Promise<{ image: string; thumb: string }> {
  const img = await loadImage(file);
  const { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h) throw new Error("unreadable image");

  const scale = Math.min(1, SEND_SIZE / Math.max(w, h));
  const full = document.createElement("canvas");
  full.width = Math.round(w * scale);
  full.height = Math.round(h * scale);
  full.getContext("2d")!.drawImage(img, 0, 0, full.width, full.height);

  const side = Math.min(w, h);
  const small = document.createElement("canvas");
  small.width = THUMB_SIZE;
  small.height = THUMB_SIZE;
  small.getContext("2d")!.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, THUMB_SIZE, THUMB_SIZE);

  return {
    image: full.toDataURL("image/jpeg", 0.82).split(",")[1] ?? "",
    thumb: small.toDataURL("image/jpeg", 0.6),
  };
}

/** A little over the server's own deadline, for when the phone loses the server altogether. */
const GIVE_UP_MS = 35_000;

type Answer = { estimate?: FoodEstimate; error?: ScanFailure };

/** Calls one of the app's own food routes and sorts the reply into an answer or a reason. */
async function ask(url: string, init?: RequestInit): Promise<{ ok: boolean; body: Answer | null; code: ScanFailure }> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(GIVE_UP_MS) });
  } catch (error) {
    const slow = error instanceof DOMException && error.name === "TimeoutError";
    return { ok: false, body: null, code: slow ? "slow" : "offline" };
  }
  // A lapsed session is bounced to the sign-in page rather than answered.
  if (response.redirected || !response.headers.get("content-type")?.includes("application/json")) {
    return { ok: false, body: null, code: response.redirected ? "signed_out" : "failed" };
  }
  const body = (await response.json().catch(() => null)) as Answer | null;
  return { ok: response.ok, body, code: body?.error ?? "failed" };
}

const post = (body: object): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Sends a photo of a meal for an estimate. `hint` is an optional detail from the person who ate it. */
export async function scanFood(image: string, hint?: string): Promise<ScanResult> {
  if (!(await scanConsent())) return { ok: false, code: "no_consent" };
  const { ok, body, code } = await ask("/api/food-scan", post({ image, hint: hint?.trim() || undefined }));
  return ok && body?.estimate ? { ok: true, estimate: body.estimate } : { ok: false, code };
}

/** Sends a meal described in words ("2 eggs on toast") for an estimate. */
export async function describeFood(text: string): Promise<ScanResult> {
  if (!(await scanConsent())) return { ok: false, code: "no_consent" };
  const { ok, body, code } = await ask("/api/food-scan", post({ mode: "text", text: text.trim() }));
  return ok && body?.estimate ? { ok: true, estimate: body.estimate } : { ok: false, code };
}

/** A food as it was logged before, ready to log again. Calories are null for protein-only entries. */
export type KnownFood = {
  key: string;
  name: string;
  protein: number;
  calories: number | null;
  carbs: number;
  fat: number;
  thumb: string | null;
  facts: FoodFacts | null;
};

type FoodRow = {
  label?: string | null;
  name?: string;
  grams: number;
  calories: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  thumb: string | null;
  facts?: unknown;
};

export function knownFood(row: FoodRow): KnownFood | null {
  const name = (row.label ?? row.name ?? "").trim();
  if (!name) return null;
  return {
    key: `${name.toLowerCase()}|${row.calories ?? "p"}|${row.grams}`,
    name,
    protein: row.grams,
    calories: row.calories,
    carbs: row.carbs_g ?? 0,
    fat: row.fat_g ?? 0,
    thumb: row.thumb,
    facts: readFacts(row.facts),
  };
}

/** Named foods from the log, newest first, each one once. */
export function recentFoods(logs: (FoodRow & { created_at: string })[], limit = 8): KnownFood[] {
  const seen = new Set<string>();
  const foods: KnownFood[] = [];
  for (const log of [...logs].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const food = knownFood(log);
    if (!food || seen.has(food.key)) continue;
    seen.add(food.key);
    foods.push(food);
    if (foods.length >= limit) break;
  }
  return foods;
}

/** What to tell someone when a scan doesn't come back. Never blames them. */
export const SCAN_MESSAGE: Record<ScanFailure, { title: string; body: string }> = {
  signed_out: { title: "You've been signed out", body: "Sign in again, then retake the photo." },
  no_consent: {
    title: "Nothing was sent",
    body: "An estimate needs your OK to send the meal for analysis. You can still add it by hand.",
  },
  not_configured: {
    title: "Food scan isn't switched on yet",
    body: "The app needs a Claude API key on the server before it can read photos. You can still add this meal by hand.",
  },
  too_fast: {
    title: "That's a lot of scans at once",
    body: "Give it a few minutes, then scan again. You can still add meals by hand.",
  },
  daily_limit: {
    title: "That's today's scans used",
    body: "Scans come back over the next 24 hours. You can still add meals by hand.",
  },
  monthly_limit: {
    title: "That's this month's scans used",
    body: "Scans come back as the oldest ones pass 30 days. You can still add meals by hand.",
  },
  busy: { title: "The scanner is busy", body: "Give it a moment and try again." },
  bad_photo: { title: "That photo couldn't be read", body: "Try another photo, a little closer and in good light." },
  declined: { title: "That photo couldn't be analysed", body: "Try a different photo, or add the meal by hand." },
  offline: { title: "No connection", body: "Check your connection and try again." },
  slow: { title: "That took too long", body: "The scan was stopped. Try again, or add the meal by hand." },
  no_food: { title: "No food in that photo", body: "Nothing was logged." },
  failed: { title: "The scan didn't come back", body: "Try again, or add the meal by hand." },
};
