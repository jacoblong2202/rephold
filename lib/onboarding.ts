/**
 * Onboarding's answers and the order of its screens. Nothing here touches the
 * database: answers live on the device until the last screen saves them.
 */
import { addDays, fromISO, weekdayOf } from "./dates";
import type { Experience, Goal, Kit, Minutes, PlanAnswers } from "./planBuilder";
import { KIT_PRESETS } from "./planBuilder";
import { feetToCm, planTargets, type Body, type Pace, type Sex, type Targets } from "./targets";
import type { Unit } from "./units";
import { bodyWeightIn, bodyWeightToKg, GOAL_STEP, WEIGHT_LIMITS } from "./weight";

export type MainGoal = "lose" | "muscle" | "strength" | "consistent";

export const MAIN_GOALS: { value: MainGoal; label: string }[] = [
  { value: "lose", label: "Lose the weight for good" },
  { value: "muscle", label: "Build muscle I can see" },
  { value: "strength", label: "Get properly strong" },
  { value: "consistent", label: "Just stop quitting" },
];

/** How each reason for being here shapes the workouts. */
const PLAN_GOAL: Record<MainGoal, Goal> = { lose: "general", muscle: "muscle", strength: "strength", consistent: "general" };

/** What has stopped them before. The flow answers it on the next screen and leads the paywall with it. */
export type Struggle = "fade" | "slip" | "progress" | "food" | "busy";

export const STRUGGLES: { value: Struggle; label: string }[] = [
  { value: "fade", label: "I always quit after a few weeks" },
  { value: "slip", label: "One bad day and I bin the lot" },
  { value: "progress", label: "I work hard and look the same" },
  { value: "food", label: "I train, then ruin it with food" },
  { value: "busy", label: "I'm knackered after work" },
];

/** Who they want to be in 90 days. `you` hands the answer back as
 *  something to go and do, `done` as something they have done. */
export type Desire = "mirror" | "strong" | "clothes" | "energy" | "finish";

export const DESIRES: { value: Desire; label: string; you: string; done: string; to: string; same: string }[] = [
  {
    value: "mirror",
    label: "Liking what I see in the mirror",
    you: "Like what you see in the mirror",
    done: "You like what you see in the mirror",
    to: "liking what you see in the mirror",
    same: "Same mirror",
  },
  {
    value: "strong",
    label: "Lifting what I can't move today",
    you: "Lift what you can't move today",
    done: "You lift what you couldn't even move",
    to: "lifting what you can't move today",
    same: "Same weight on the bar",
  },
  {
    value: "clothes",
    label: "Clothes that fit how I want",
    you: "Wear clothes that fit how you want",
    done: "Your clothes fit how you want",
    to: "clothes that fit how you want",
    same: "Same clothes that don't fit",
  },
  {
    value: "energy",
    label: "Energy left at the end of the day",
    you: "Have energy left at the end of the day",
    done: "You've got energy left at the end of the day",
    to: "energy left at the end of the day",
    same: "Same flat evenings",
  },
  {
    value: "finish",
    label: "Finishing something, for once",
    you: "Finish something, for once",
    done: "You finished something",
    to: "finishing something, for once",
    same: "Another thing left unfinished",
  },
];

export const desireOf = (a: Answers) => DESIRES.find((d) => d.value === a.desire) ?? null;

// ── what it has cost so far ─────────────────────────────────────────────
// Asked in ranges, so every sum below uses one number for each range and the screens say "about".
// None of it is saved to the account.

export type Years = "under1" | "1to2" | "3to5" | "5to10" | "over10";
export const YEARS: { value: Years; label: string; years: number; said: string }[] = [
  { value: "under1", label: "Under a year", years: 0.5, said: "Months" },
  { value: "1to2", label: "1 to 2 years", years: 1.5, said: "Over a year" },
  { value: "3to5", label: "3 to 5 years", years: 4, said: "About 4 years" },
  { value: "5to10", label: "5 to 10 years", years: 7, said: "About 7 years" },
  { value: "over10", label: "Over 10 years", years: 12, said: "Over 10 years" },
];

export type Restarts = "few" | "3to5" | "6to10" | "lost";
export const RESTARTS: { value: Restarts; label: string; times: number; said: string }[] = [
  { value: "few", label: "Once or twice", times: 2, said: "twice" },
  { value: "3to5", label: "3 to 5 times", times: 4, said: "about 4 times" },
  { value: "6to10", label: "6 to 10 times", times: 8, said: "about 8 times" },
  { value: "lost", label: "I've lost count", times: 12, said: "more times than you can count" },
];

export type Lasts = "fortnight" | "month" | "months" | "longer";
export const LASTS: { value: Lasts; label: string; weeks: number; said: string }[] = [
  { value: "fortnight", label: "A week or two", weeks: 1.5, said: "fortnight" },
  { value: "month", label: "About a month", weeks: 4, said: "month" },
  { value: "months", label: "2 to 3 months", weeks: 10, said: "couple of months" },
  { value: "longer", label: "Longer than that", weeks: 20, said: "few months" },
];

export type Gym = "all" | "some" | "cancelled" | "never";
export const GYMS: { value: Gym; label: string; share: number }[] = [
  { value: "all", label: "The whole time", share: 1 },
  { value: "some", label: "Some of it", share: 0.5 },
  { value: "cancelled", label: "No, I cancelled", share: 0 },
  { value: "never", label: "Never had one", share: 0 },
];
export const GYM_PRICE = { min: 5, max: 200, step: 5, start: 35 };

/** `said` is their line handed back, and `flip` is what is true on day 90 instead. */
export type Says = "monday" | "discipline" | "works" | "busy" | "point";
export const SAYS: { value: Says; label: string; said: string; flip: string }[] = [
  { value: "monday", label: "“I'll start again Monday”", said: "I'll start again Monday.", flip: "There is no Monday. You never stopped." },
  { value: "discipline", label: "“I've just got no discipline”", said: "I've just got no discipline.", flip: "90 days in a row. That's discipline." },
  { value: "works", label: "“It doesn't work for me”", said: "It doesn't work for me.", flip: "It worked. You've got the numbers." },
  { value: "busy", label: "“I'm too busy right now”", said: "I'm too busy right now.", flip: "You were busy for 90 days. You did it anyway." },
  { value: "point", label: "“What's the point”", said: "What's the point.", flip: "You're looking at the point." },
];

export type Cost = "trust" | "telling" | "photos" | "older" | "kids" | "tired" | "identity";
export const MAX_COSTS = 3;
export const COSTS: { value: Cost; label: string; flip: string }[] = [
  { value: "trust", label: "My word means nothing to me any more", flip: "You said 90 days. You did 90 days." },
  { value: "telling", label: "I've stopped telling people when I start", flip: "You told people. Then you did it." },
  { value: "photos", label: "I avoid mirrors, photos and the beach", flip: "You're in the photo." },
  { value: "older", label: "I feel older than I am", flip: "You move like you used to." },
  { value: "kids", label: "My kids are learning this from me", flip: "Your kids watched you not quit." },
  { value: "tired", label: "I'm tired before the day has started", flip: "You wake up with something left in the tank." },
  { value: "identity", label: "I've started to think this is just who I am", flip: "It was never who you are. It was a pattern, and you broke it." },
];

export type NextYear = "fine" | "annoyed" | "gutted" | "cant";
export const NEXT_YEAR: { value: NextYear; label: string }[] = [
  { value: "fine", label: "I'd be fine with it" },
  { value: "annoyed", label: "I'd be annoyed" },
  { value: "gutted", label: "I'd be gutted" },
  { value: "cant", label: "I can't do another year" },
];

/** `line` goes under the headline on the plan and the paywall. */
export type Notices = "me" | "partner" | "kids" | "mates" | "nobody";
export const NOTICES: { value: Notices; label: string; line: string }[] = [
  { value: "me", label: "Me", line: "You noticed first." },
  { value: "partner", label: "My partner", line: "Your partner's noticed." },
  { value: "kids", label: "My kids", line: "Your kids watched you not quit." },
  { value: "mates", label: "My mates at the gym", line: "Your mates at the gym have noticed." },
  { value: "nobody", label: "Nobody needs to. I'll know.", line: "Nobody needed to notice. You know." },
];

export const noticesOf = (a: Answers) => NOTICES.find((n) => n.value === a.notices) ?? null;

/** The lines they picked, each with what is true on day 90 instead. Their own words first. */
export function flipsOf(a: Answers): { said: string; flip: string }[] {
  const says = SAYS.find((s) => s.value === a.says);
  return [
    ...(says ? [{ said: says.said, flip: says.flip }] : []),
    ...COSTS.filter((c) => a.costs.includes(c.value)).map((c) => ({ said: `${c.label}.`, flip: c.flip })),
  ];
}

export type Billing = "yearly" | "monthly";

export type Answers = {
  name: string;
  goal: MainGoal;
  /** Both null until answered. They shape the words only, and are never saved to the account. */
  struggle: Struggle | null;
  desire: Desire | null;
  /** How it has gone so far. Like the two above, these shape the words and are never saved to the account. */
  years: Years | null;
  restarts: Restarts | null;
  lasts: Lasts | null;
  gym: Gym | null;
  /** Pounds a month. */
  gymPrice: number;
  says: Says | null;
  costs: Cost[];
  nextYear: NextYear | null;
  notices: Notices | null;
  days: number[];
  kit: Kit[];
  experience: Experience;
  minutes: Minutes;
  unit: Unit;
  sex: Sex | null;
  /** Typed text, so a half-typed number is never rewritten under the person's thumb. */
  age: string;
  heightCm: string;
  feet: string;
  inches: string;
  /** In the shown unit. */
  weight: string;
  /** Null until the goal weight screen, or to hold today's weight. */
  goalKg: number | null;
  pace: Pace;
  habits: string[];
  /** Ones the person typed in, so their chips stay on screen. */
  extraHabits: string[];
  billing: Billing;
};

export const DEFAULT_ANSWERS: Answers = {
  name: "",
  goal: "muscle",
  struggle: null,
  desire: null,
  years: null,
  restarts: null,
  lasts: null,
  gym: null,
  gymPrice: GYM_PRICE.start,
  says: null,
  costs: [],
  nextYear: null,
  notices: null,
  days: [1, 3, 5],
  kit: KIT_PRESETS[0].kit,
  experience: "new",
  minutes: 45,
  unit: "kg",
  sex: null,
  age: "",
  heightCm: "",
  feet: "",
  inches: "",
  weight: "",
  goalKg: null,
  pace: "standard",
  habits: [],
  extraHabits: [],
  billing: "yearly",
};

export const MAX_HABITS = 5;
/** Taking one of these is a habit like any other. They start the day, so they land in the morning. */
export const SUPPLEMENTS = ["Creatine", "Vitamin D", "Omega-3", "Magnesium"];
export const HABITS = [
  "10,000 steps",
  "Creatine",
  "Stretch 10 min",
  "2 litres of water",
  "In bed by 11",
  "Vitamin D",
  "No phone in bed",
  "Omega-3",
  "Magnesium",
];

// ── screens ─────────────────────────────────────────────────────────────

export type StepId =
  | "welcome"
  | "name"
  | "goal"
  | "about"
  | "truth"
  | "years"
  | "restarts"
  | "lasts"
  | "cost"
  | "gym"
  | "gymPrice"
  | "money"
  | "says"
  | "costs"
  | "playback"
  | "nextYear"
  | "struggle"
  | "turn"
  | "stretches"
  | "record"
  | "desire"
  | "notices"
  | "day90"
  | "days"
  | "kit"
  | "week"
  | "height"
  | "weight"
  | "goalWeight"
  | "habits"
  | "building"
  | "numbers"
  | "versions"
  | "commit"
  | "plan"
  | "paywall"
  | "dayOne";

/** What the programme is called, everywhere it is named. */
export const PROGRAMME = "The 90-Day Rebuild";

/** The five parts the progress bar shows. Welcome and everything from the two versions on sit outside it. */
export const CHAPTERS: { label: string; steps: StepId[] }[] = [
  { label: "You", steps: ["name", "goal", "about"] },
  {
    label: "So far",
    steps: ["truth", "years", "restarts", "lasts", "cost", "gym", "gymPrice", "money", "says", "costs", "playback", "nextYear"],
  },
  { label: "The turn", steps: ["struggle", "turn", "stretches", "record"] },
  { label: "Day 90", steps: ["desire", "notices", "day90"] },
  { label: "Your plan", steps: ["days", "kit", "week", "height", "weight", "goalWeight", "habits", "building", "numbers"] },
];

/** Screens that show the person something rather than ask a question. */
export const REVEALS: StepId[] = [
  "cost",
  "money",
  "playback",
  "turn",
  "stretches",
  "record",
  "day90",
  "week",
  "building",
  "numbers",
  "versions",
  "commit",
  "plan",
  "paywall",
  "dayOne",
];

const ORDER: StepId[] = ["welcome", ...CHAPTERS.flatMap((c) => c.steps), "versions", "commit", "plan", "paywall", "dayOne"];

/** The screens this person sees, in order. */
export function stepsFor(a: Answers): StepId[] {
  const skip = new Set<StepId>();
  if (!setsGoalWeight(a)) skip.add("goalWeight");
  // The gym questions are for adults with a cost to add up, and the sum for those who kept paying.
  if (historyOf(a) === null || !isAdult(a)) for (const s of ["gym", "gymPrice", "money"] as const) skip.add(s);
  else if (!paidForGym(a)) for (const s of ["gymPrice", "money"] as const) skip.add(s);
  // The record chart needs a record, and one short enough to sit inside the 90 days.
  if (recordDayOf(a) === null) skip.add("record");
  return ORDER.filter((s) => !skip.has(s));
}

const isAdult = (a: Answers) => (ageOf(a) ?? ADULT_AGE) >= ADULT_AGE;
export const setsGoalWeight = (a: Answers) => a.goal !== "consistent" && isAdult(a);

/** Calorie deficits are for adults. Anyone younger is set up to hold their weight. */
export const ADULT_AGE = 18;
const LIMITS = { age: { min: 13, max: 90 }, heightCm: { min: 120, max: 230 } };

// ── reading the answers ─────────────────────────────────────────────────

const whole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : null);
const decimal = (text: string) => (/^\d+([.,]\d+)?$/.test(text.trim()) ? Number(text.trim().replace(",", ".")) : null);
const within = (n: number | null, { min, max }: { min: number; max: number }) => (n !== null && n >= min && n <= max ? n : null);

export const ageOf = (a: Answers) => within(whole(a.age), LIMITS.age);

export function heightCmOf(a: Answers): number | null {
  if (a.unit === "kg") return within(whole(a.heightCm), LIMITS.heightCm);
  const feet = whole(a.feet);
  const inches = a.inches.trim() === "" ? 0 : whole(a.inches);
  if (feet === null || inches === null || inches > 11) return null;
  return within(feetToCm(feet, inches), LIMITS.heightCm);
}

export function weightKgOf(a: Answers): number | null {
  const shown = within(decimal(a.weight), WEIGHT_LIMITS[a.unit]);
  return shown === null ? null : bodyWeightToKg(shown, a.unit);
}

/** Everything the calorie sum needs, or null while any of it is missing. */
export function bodyOf(a: Answers): Body | null {
  const age = ageOf(a);
  const heightCm = heightCmOf(a);
  const weightKg = weightKgOf(a);
  return a.sex && age !== null && heightCm !== null && weightKg !== null ? { sex: a.sex, age, heightCm, weightKg } : null;
}

/** The ends of each ruler. Heights in feet are counted in inches. */
export const RULERS = {
  age: LIMITS.age,
  cm: LIMITS.heightCm,
  inches: { min: 48, max: 90 },
  kg: { min: 30, max: 300 },
  lb: { min: 66, max: 660 },
} as const;

/** Where each ruler opens, and what counts as the answer if it is left there. */
export function openingNumbers(a: Answers) {
  const woman = a.sex === "female";
  const cm = heightCmOf(a) ?? (woman ? 164 : 178);
  const kg = weightKgOf(a);
  return {
    age: ageOf(a) ?? 28,
    cm,
    inches: Math.round(cm / 2.54),
    weight: kg !== null ? bodyWeightIn(kg, a.unit) : a.unit === "kg" ? (woman ? 65 : 80) : woman ? 145 : 175,
  };
}

export const heightInInches = (total: number): Partial<Answers> => ({
  feet: String(Math.floor(total / 12)),
  inches: String(total % 12),
});

/** The number a ruler was left on, for someone who agreed with it and never moved it. */
export function settleRuler(a: Answers, step: StepId): Partial<Answers> {
  const open = openingNumbers(a);
  if (step === "about" && ageOf(a) === null) return { age: String(open.age) };
  if (step === "height" && heightCmOf(a) === null) return a.unit === "kg" ? { heightCm: String(open.cm) } : heightInInches(open.inches);
  if (step === "weight" && weightKgOf(a) === null) return { weight: String(open.weight) };
  return {};
}

/** The lowest goal weight offered: a body mass index of 18.5 for this height. */
export const lowestGoalKg = (heightCm: number) => 18.5 * (heightCm / 100) ** 2;

const roundTo = (n: number, step: number) => Math.round(n / step) * step;
const roundUpTo = (n: number, step: number) => Math.ceil(n / step - 1e-9) * step;

/**
 * What the goal weight stepper allows, in the shown unit. Nobody is offered a goal
 * under a healthy weight for their height, unless they are already under it, and
 * then no lower than where they are.
 */
export function goalBounds(body: Body, unit: Unit) {
  const step = GOAL_STEP[unit];
  const healthy = roundUpTo(bodyWeightIn(lowestGoalKg(body.heightCm), unit), step);
  const current = roundTo(bodyWeightIn(body.weightKg, unit), step);
  const min = Math.max(WEIGHT_LIMITS[unit].min, Math.min(healthy, current));
  return { step, min, max: WEIGHT_LIMITS[unit].max, atHealthyFloor: min === healthy };
}

const SUGGESTED_CHANGE_KG: Record<MainGoal, number> = { lose: -5, muscle: 3, strength: 0, consistent: 0 };

/**
 * The goal weight to open the stepper on: the person's own if they have set one,
 * else a starting point for their goal. Always a whole step inside the bounds.
 */
export function settledGoalKg(a: Answers, body: Body): number {
  const { step, min, max } = goalBounds(body, a.unit);
  const wanted = a.goalKg ?? body.weightKg + SUGGESTED_CHANGE_KG[a.goal];
  const shown = Math.max(min, Math.min(max, roundTo(bodyWeightIn(wanted, a.unit), step)));
  return bodyWeightToKg(shown, a.unit);
}

export const planAnswersOf = (a: Answers): PlanAnswers => ({
  goal: PLAN_GOAL[a.goal],
  kit: a.kit,
  days: a.days,
  experience: a.experience,
  minutes: a.minutes,
});

export function targetsOf(a: Answers, today: string): Targets | null {
  const body = bodyOf(a);
  if (!body) return null;
  return planTargets({
    body,
    goalKg: setsGoalWeight(a) ? a.goalKg : null,
    pace: a.pace,
    trainingDays: a.days.length,
    today,
  });
}

// ── words ───────────────────────────────────────────────────────────────

/** "80 kg" or "176.5 lb": one decimal only when it carries something. */
export function weightLabel(kg: number, unit: Unit): string {
  const shown = bodyWeightIn(kg, unit);
  return `${Number.isInteger(shown) ? shown : shown.toFixed(1)} ${unit}`;
}

/** "0.25 kg a week" or "0.55 lb a week": a pace, to two decimals at most. */
export const paceLabel = (weeklyKg: number, unit: Unit) =>
  `${Number((bodyWeightIn(weeklyKg * 100, unit) / 100).toFixed(2))} ${unit} a week`;

const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });
const dayMonthYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** "14 March", with the year once it isn't this one. */
export const goalDateLabel = (iso: string, today: string) =>
  (iso.slice(0, 4) === today.slice(0, 4) ? dayMonth : dayMonthYear).format(fromISO(iso));

// ── the road ahead ──────────────────────────────────────────────────────

/** How far ahead the desire question asks them to look. */
export const HORIZON_DAYS = 90;

export type Milestone = {
  date: string;
  /** Days from today. */
  day: number;
  /** Planned sessions from today up to this date. */
  sessions: number;
  /** Where the plan puts their weight by then. Null when it is holding. */
  weightKg: number | null;
  /** The day the goal weight is due. */
  goal: boolean;
  /** Where the answer to "what do you want to notice?" belongs. */
  desire: boolean;
};

const sessionsBy = (days: number[], today: string, count: number) => {
  let n = 0;
  for (let i = 0; i < count; i++) if (days.includes(weekdayOf(addDays(today, i)))) n++;
  return n;
};

/**
 * One week, one month, 90 days, and the goal date when there is one. A fixed point
 * that lands close to the goal date gives way to it, so no two say the same thing.
 */
export function milestonesOf(a: Answers, targets: Targets | null, today: string): Milestone[] {
  const body = bodyOf(a);
  const goalKg = setsGoalWeight(a) ? a.goalKg : null;
  const goalDay = body && goalKg !== null && targets?.goalDate && targets.weeks !== null ? Math.ceil(targets.weeks * 7) : null;
  const fixed = [7, 30, HORIZON_DAYS].filter((d) => goalDay === null || Math.abs(d - goalDay) > Math.max(3, d * 0.15));
  const stops = [...fixed, ...(goalDay === null ? [] : [goalDay])].sort((x, y) => x - y);
  const desireDay = fixed.includes(HORIZON_DAYS) ? HORIZON_DAYS : goalDay;

  return stops.map((day) => {
    let weightKg: number | null = null;
    if (body && targets && goalKg !== null && goalDay !== null) {
      const moved = (targets.weeklyKg * day) / 7;
      weightKg =
        day >= goalDay ? goalKg : targets.direction === "lose" ? body.weightKg - moved : body.weightKg + moved;
    }
    return {
      date: addDays(today, day),
      day,
      sessions: sessionsBy(a.days, today, day),
      weightKg,
      goal: day === goalDay,
      desire: day === desireDay,
    };
  });
}

// ── the cost so far ─────────────────────────────────────────────────────

const WEEKS_A_YEAR = 52;
const WEEKS_A_MONTH = WEEKS_A_YEAR / 12;

export type History = {
  /** Weeks since they first tried, the weeks of that they trained, and the rest. */
  weeks: number;
  trained: number;
  lost: number;
  restarts: number;
  /** Days their usual attempt lasts: the record to beat. */
  recordDays: number;
  years: (typeof YEARS)[number];
  times: (typeof RESTARTS)[number];
  lasts: (typeof LASTS)[number];
  /** The same pattern carried forward, for adults. */
  ahead: { by: string; years: number; trainedMonths: number; restarts: number } | null;
};

/**
 * What starting again has cost, worked out from their three answers and nothing else.
 * Null for someone who is new to this, or who has kept going most of the time: there
 * is no cost to show them, and the flow says so instead.
 */
export function historyOf(a: Answers): History | null {
  const years = YEARS.find((y) => y.value === a.years);
  const times = RESTARTS.find((r) => r.value === a.restarts);
  const lasts = LASTS.find((l) => l.value === a.lasts);
  if (!years || !times || !lasts || years.value === "under1") return null;

  const weeks = Math.round(years.years * WEEKS_A_YEAR);
  const trained = Math.round(times.times * lasts.weeks);
  if (trained > weeks * 0.6) return null;

  const age = ageOf(a);
  let ahead: History["ahead"] = null;
  if (age !== null && age >= ADULT_AGE) {
    // The next round birthday that is at least five years off, while that is still a sensible thing to say.
    const birthday = Math.ceil((age + 5) / 10) * 10;
    const span = age <= 65 ? birthday - age : 5;
    ahead = {
      by: age <= 65 ? `by ${birthday}` : "in the next 5 years",
      years: span,
      trainedMonths: Math.max(1, Math.round((span * 12 * trained) / weeks)),
      restarts: Math.max(1, Math.round((times.times / years.years) * span)),
    };
  }
  return { weeks, trained, lost: weeks - trained, restarts: times.times, recordDays: Math.round(lasts.weeks * 7), years, times, lasts, ahead };
}

/** The first day past their usual attempt, when that falls inside the 90. Null when there is no record to beat. */
export function recordDayOf(a: Answers): number | null {
  const history = historyOf(a);
  return history && history.recordDays < HORIZON_DAYS - 10 ? history.recordDays + 1 : null;
}

/** What the same pattern does to the next twelve months: restarts, and pounds to a gym they are not in. */
export function yearAheadOf(a: Answers): { restarts: number; pounds: number | null } | null {
  const history = historyOf(a);
  if (!history) return null;
  const share = GYMS.find((g) => g.value === a.gym)?.share ?? 0;
  const pounds = isAdult(a) && share > 0 ? Math.round((a.gymPrice * 12 * share * (history.lost / history.weeks)) / 10) * 10 : 0;
  return { restarts: Math.max(1, Math.round(history.times.times / history.years.years)), pounds: pounds > 0 ? pounds : null };
}

const paidForGym = (a: Answers) => (GYMS.find((g) => g.value === a.gym)?.share ?? 0) > 0;

/** Pounds spent on a gym while not going, to the nearest 50. Null when there is nothing to add up. */
export function moneyOf(a: Answers): { pounds: number; months: number } | null {
  const history = historyOf(a);
  const share = GYMS.find((g) => g.value === a.gym)?.share ?? 0;
  if (!history || share === 0) return null;
  const months = Math.round((history.lost / WEEKS_A_MONTH) * share);
  const pounds = Math.round((months * a.gymPrice) / 50) * 50;
  return pounds > 0 ? { pounds, months } : null;
}

/** Where the plan puts them a number of days from today. */
export function outlookAt(a: Answers, targets: Targets | null, today: string, day: number) {
  const body = bodyOf(a);
  const goalKg = setsGoalWeight(a) ? a.goalKg : null;
  let weightKg: number | null = null;
  if (body && targets && goalKg !== null && targets.direction !== "hold" && targets.weeklyKg > 0) {
    const moved = (targets.weeklyKg * day) / 7;
    weightKg = targets.direction === "lose" ? Math.max(goalKg, body.weightKg - moved) : Math.min(goalKg, body.weightKg + moved);
  }
  return { day, date: addDays(today, day), sessions: sessionsBy(a.days, today, day), weightKg };
}

// ── keeping answers through a reload ────────────────────────────────────

type Saved = { answers: Answers; step: StepId };
const key = (userId: string) => `rephold:onboarding:${userId}`;

export function loadSaved(userId: string): Saved | null {
  try {
    const raw = window.localStorage.getItem(key(userId));
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<Saved>;
    if (!saved.answers || typeof saved.step !== "string") return null;
    // Answers saved by an older build may lack a field: the defaults fill it in.
    return { answers: { ...DEFAULT_ANSWERS, ...saved.answers }, step: saved.step };
  } catch {
    return null;
  }
}

export function storeSaved(userId: string, saved: Saved) {
  try {
    window.localStorage.setItem(key(userId), JSON.stringify(saved));
  } catch {
    // A full or blocked store only costs the resume, never the flow.
  }
}

export function clearSaved(userId: string) {
  try {
    window.localStorage.removeItem(key(userId));
  } catch {
    // Nothing to clear.
  }
}
