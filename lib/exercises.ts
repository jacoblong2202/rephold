/**
 * The built-in exercise library. Exercises are keyed by name everywhere (workouts,
 * session plans, set logs), so renaming an entry here orphans its history: add, don't rename.
 */

export type Group = "back" | "chest" | "core" | "shoulders" | "arms" | "legs";

export type Muscle =
  | "lats"
  | "upper_back"
  | "lower_back"
  | "traps"
  | "chest"
  | "abs"
  | "obliques"
  | "front_delts"
  | "side_delts"
  | "rear_delts"
  | "biceps"
  | "triceps"
  | "forearms"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "calves"
  | "adductors";

export type Equipment =
  | "barbell"
  | "dumbbell"
  | "kettlebell"
  | "machine"
  | "cable"
  | "band"
  | "rings"
  | "bar"
  | "bodyweight";

export type Exercise = {
  name: string;
  /** The muscle a set counts fully towards. */
  muscle: Muscle;
  /** Helper muscles: a set counts half towards each. */
  also: Muscle[];
  equipment: Equipment;
  /** Also needs a bench. */
  bench: boolean;
  /** No weight to enter by default. */
  bodyweight: boolean;
  /** Held for time: the reps column holds seconds. */
  timed: boolean;
  /** 1 simple, 2 takes some practice, 3 advanced. The plan builder never picks a 3. */
  level: 1 | 2 | 3;
  /** Set on exercises the user added themselves. */
  customId?: string;
};

/** Clockwise from the top left, the order the balance chart draws them in. */
export const GROUPS: Group[] = ["back", "chest", "core", "shoulders", "arms", "legs"];

export const GROUP_LABEL: Record<Group, string> = {
  back: "Back",
  chest: "Chest",
  core: "Core",
  shoulders: "Shoulders",
  arms: "Arms",
  legs: "Legs",
};

export const MUSCLE_GROUP: Record<Muscle, Group> = {
  lats: "back",
  upper_back: "back",
  lower_back: "back",
  traps: "back",
  chest: "chest",
  abs: "core",
  obliques: "core",
  front_delts: "shoulders",
  side_delts: "shoulders",
  rear_delts: "shoulders",
  biceps: "arms",
  triceps: "arms",
  forearms: "arms",
  quads: "legs",
  hamstrings: "legs",
  glutes: "legs",
  calves: "legs",
  adductors: "legs",
};

export const MUSCLE_LABEL: Record<Muscle, string> = {
  lats: "Lats",
  upper_back: "Upper back",
  lower_back: "Lower back",
  traps: "Traps",
  chest: "Chest",
  abs: "Abs",
  obliques: "Obliques",
  front_delts: "Front delts",
  side_delts: "Side delts",
  rear_delts: "Rear delts",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  calves: "Calves",
  adductors: "Inner thigh",
};

export const MUSCLES = Object.keys(MUSCLE_GROUP) as Muscle[];
export const musclesIn = (group: Group) => MUSCLES.filter((m) => MUSCLE_GROUP[m] === group);

export const EQUIPMENT: Equipment[] = [
  "barbell",
  "dumbbell",
  "kettlebell",
  "machine",
  "cable",
  "band",
  "rings",
  "bar",
  "bodyweight",
];

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: "Barbell",
  dumbbell: "Dumbbells",
  kettlebell: "Kettlebell",
  machine: "Machines",
  cable: "Cables",
  band: "Bands",
  rings: "Rings",
  bar: "Pull-up bar",
  bodyweight: "Bodyweight",
};

/** Kit where there's normally no weight to write down. */
const UNLOADED: Equipment[] = ["bodyweight", "rings", "bar", "band"];

/**
 * name, main muscle, helper muscles, equipment, flags.
 * Flags: b needs a bench · t timed hold · w no weight to enter · 2 / 3 difficulty.
 */
type Entry = [name: string, muscle: Muscle, also: string, equipment: Equipment, flags?: string];

const ENTRIES: Entry[] = [
  // ── Chest ───────────────────────────────────────────────────────────
  ["Bench press", "chest", "front_delts triceps", "barbell", "b2"],
  ["Incline bench press", "chest", "front_delts triceps", "barbell", "b2"],
  ["Decline bench press", "chest", "triceps", "barbell", "b2"],
  ["Dumbbell bench press", "chest", "front_delts triceps", "dumbbell", "b"],
  ["Incline dumbbell press", "chest", "front_delts triceps", "dumbbell", "b"],
  ["Dumbbell floor press", "chest", "triceps front_delts", "dumbbell"],
  ["Kettlebell floor press", "chest", "triceps front_delts", "kettlebell"],
  ["Smith machine bench press", "chest", "front_delts triceps", "machine"],
  ["Machine chest press", "chest", "front_delts triceps", "machine"],
  ["Push-up", "chest", "front_delts triceps", "bodyweight"],
  ["Knee push-up", "chest", "front_delts triceps", "bodyweight"],
  ["Incline push-up", "chest", "front_delts triceps", "bodyweight"],
  ["Decline push-up", "chest", "front_delts triceps", "bodyweight"],
  ["Wide push-up", "chest", "front_delts triceps", "bodyweight"],
  ["Archer push-up", "chest", "triceps front_delts", "bodyweight", "2"],
  ["Band push-up", "chest", "front_delts triceps", "band"],
  ["Ring push-up", "chest", "front_delts triceps abs", "rings"],
  ["Ring fly", "chest", "front_delts abs", "rings", "2"],
  ["Ring dip", "chest", "triceps front_delts", "rings", "2"],
  ["Chest dip", "chest", "triceps front_delts", "bar", "2"],
  ["Cable fly", "chest", "front_delts", "cable"],
  ["Dumbbell fly", "chest", "front_delts", "dumbbell", "b"],
  ["Pec deck", "chest", "", "machine"],
  ["Band chest press", "chest", "front_delts triceps", "band"],
  ["Band fly", "chest", "front_delts", "band"],

  // ── Back: lats ──────────────────────────────────────────────────────
  ["Pull-up", "lats", "biceps upper_back", "bar", "2"],
  ["Chin-up", "lats", "biceps upper_back", "bar", "2"],
  ["Neutral-grip pull-up", "lats", "biceps upper_back", "bar", "2"],
  ["Negative pull-up", "lats", "biceps upper_back", "bar"],
  ["Band-assisted pull-up", "lats", "biceps upper_back", "bar"],
  ["Assisted pull-up", "lats", "biceps upper_back", "machine"],
  ["Ring pull-up", "lats", "biceps upper_back", "rings", "2"],
  ["Ring chin-up", "lats", "biceps upper_back", "rings", "2"],
  ["Lat pulldown", "lats", "biceps upper_back", "cable"],
  ["Close-grip pulldown", "lats", "biceps upper_back", "cable"],
  ["Straight-arm pulldown", "lats", "", "cable"],
  ["Band lat pulldown", "lats", "biceps upper_back", "band"],
  ["Band straight-arm pulldown", "lats", "", "band"],
  ["Dumbbell pullover", "lats", "chest", "dumbbell", "b"],
  ["Kettlebell pullover", "lats", "chest", "kettlebell"],
  ["Muscle-up", "lats", "chest triceps biceps", "bar", "3"],
  ["Ring muscle-up", "lats", "chest triceps biceps", "rings", "3"],
  ["Tuck front lever", "lats", "abs upper_back", "rings", "t3"],

  // ── Back: upper back ────────────────────────────────────────────────
  ["Barbell row", "upper_back", "lats biceps lower_back", "barbell", "2"],
  ["Pendlay row", "upper_back", "lats biceps", "barbell", "2"],
  ["T-bar row", "upper_back", "lats biceps", "barbell"],
  ["Dumbbell row", "upper_back", "lats biceps", "dumbbell"],
  ["Chest-supported row", "upper_back", "lats biceps", "dumbbell", "b"],
  ["Renegade row", "upper_back", "lats abs", "dumbbell", "2"],
  ["Kettlebell row", "upper_back", "lats biceps", "kettlebell"],
  ["Kettlebell high pull", "upper_back", "traps rear_delts glutes", "kettlebell", "2"],
  ["Seated cable row", "upper_back", "lats biceps", "cable"],
  ["Machine row", "upper_back", "lats biceps", "machine"],
  ["Inverted row", "upper_back", "lats biceps", "bar"],
  ["Ring row", "upper_back", "lats biceps", "rings"],
  ["Band row", "upper_back", "lats biceps", "band"],
  ["Band bent-over row", "upper_back", "lats biceps", "band"],

  // ── Back: lower back and traps ──────────────────────────────────────
  ["Deadlift", "lower_back", "glutes hamstrings traps", "barbell", "2"],
  ["Trap-bar deadlift", "lower_back", "glutes quads hamstrings", "barbell"],
  ["Rack pull", "lower_back", "traps glutes", "barbell", "2"],
  ["Back extension", "lower_back", "glutes hamstrings", "machine", "w"],
  ["Superman", "lower_back", "glutes", "bodyweight"],
  ["Barbell shrug", "traps", "", "barbell"],
  ["Dumbbell shrug", "traps", "", "dumbbell"],
  ["Band shrug", "traps", "", "band"],

  // ── Shoulders: pressing ─────────────────────────────────────────────
  ["Overhead press", "front_delts", "triceps side_delts", "barbell", "2"],
  ["Push press", "front_delts", "triceps quads", "barbell", "2"],
  ["Landmine press", "front_delts", "triceps chest", "barbell"],
  ["Dumbbell shoulder press", "front_delts", "triceps side_delts", "dumbbell"],
  ["Arnold press", "front_delts", "triceps side_delts", "dumbbell"],
  ["Machine shoulder press", "front_delts", "triceps side_delts", "machine"],
  ["Kettlebell press", "front_delts", "triceps side_delts", "kettlebell"],
  ["Kettlebell push press", "front_delts", "triceps quads", "kettlebell", "2"],
  ["Kettlebell clean and press", "front_delts", "glutes triceps forearms", "kettlebell", "2"],
  ["Bottoms-up kettlebell press", "front_delts", "forearms triceps", "kettlebell", "2"],
  ["Kettlebell halo", "front_delts", "side_delts abs", "kettlebell"],
  ["Turkish get-up", "front_delts", "abs glutes", "kettlebell", "2"],
  ["Band overhead press", "front_delts", "triceps side_delts", "band"],
  ["Pike push-up", "front_delts", "triceps side_delts", "bodyweight"],
  ["Wall walk", "front_delts", "triceps abs", "bodyweight", "2"],
  ["Handstand hold", "front_delts", "triceps abs", "bodyweight", "t2"],
  ["Handstand push-up", "front_delts", "triceps side_delts", "bodyweight", "3"],
  ["Ring support hold", "front_delts", "triceps chest abs", "rings", "t"],
  ["Front raise", "front_delts", "", "dumbbell"],
  ["Band front raise", "front_delts", "", "band"],

  // ── Shoulders: side and rear ────────────────────────────────────────
  ["Lateral raise", "side_delts", "", "dumbbell"],
  ["Cable lateral raise", "side_delts", "", "cable"],
  ["Band lateral raise", "side_delts", "", "band"],
  ["Upright row", "side_delts", "traps biceps", "barbell"],
  ["Band upright row", "side_delts", "traps biceps", "band"],
  ["Rear delt fly", "rear_delts", "upper_back", "dumbbell"],
  ["Reverse pec deck", "rear_delts", "upper_back", "machine"],
  ["Face pull", "rear_delts", "upper_back", "cable"],
  ["Band face pull", "rear_delts", "upper_back", "band"],
  ["Band pull-apart", "rear_delts", "upper_back", "band"],
  ["Ring face pull", "rear_delts", "upper_back", "rings"],
  ["Ring reverse fly", "rear_delts", "upper_back", "rings", "2"],

  // ── Arms: biceps ────────────────────────────────────────────────────
  ["Biceps curl", "biceps", "forearms", "barbell"],
  ["EZ-bar curl", "biceps", "forearms", "barbell"],
  ["Dumbbell curl", "biceps", "forearms", "dumbbell"],
  ["Hammer curl", "biceps", "forearms", "dumbbell"],
  ["Incline dumbbell curl", "biceps", "", "dumbbell", "b"],
  ["Concentration curl", "biceps", "", "dumbbell"],
  ["Preacher curl", "biceps", "", "machine"],
  ["Cable curl", "biceps", "forearms", "cable"],
  ["Kettlebell curl", "biceps", "forearms", "kettlebell"],
  ["Band curl", "biceps", "forearms", "band"],
  ["Band hammer curl", "biceps", "forearms", "band"],
  ["Ring curl", "biceps", "forearms", "rings"],

  // ── Arms: triceps ───────────────────────────────────────────────────
  ["Triceps pushdown", "triceps", "", "cable"],
  ["Cable overhead triceps extension", "triceps", "", "cable"],
  ["Overhead triceps extension", "triceps", "", "dumbbell"],
  ["Triceps kickback", "triceps", "", "dumbbell"],
  ["Skull crusher", "triceps", "", "barbell", "b"],
  ["Close-grip bench press", "triceps", "chest front_delts", "barbell", "b2"],
  ["Kettlebell overhead triceps extension", "triceps", "", "kettlebell"],
  ["Triceps dip", "triceps", "chest front_delts", "bar", "2"],
  ["Bench dip", "triceps", "chest front_delts", "bodyweight"],
  ["Diamond push-up", "triceps", "chest front_delts", "bodyweight"],
  ["Band pushdown", "triceps", "", "band"],
  ["Band overhead triceps extension", "triceps", "", "band"],
  ["Band kickback", "triceps", "", "band"],
  ["Ring triceps extension", "triceps", "abs", "rings", "2"],

  // ── Arms: forearms and grip ─────────────────────────────────────────
  ["Wrist curl", "forearms", "", "dumbbell"],
  ["Reverse curl", "forearms", "biceps", "barbell"],
  ["Farmer's carry", "forearms", "traps abs", "dumbbell", "t"],
  ["Kettlebell farmer's carry", "forearms", "traps abs", "kettlebell", "t"],
  ["Dead hang", "forearms", "lats", "bar", "t"],
  ["Ring dead hang", "forearms", "lats", "rings", "t"],

  // ── Legs: quads ─────────────────────────────────────────────────────
  ["Back squat", "quads", "glutes hamstrings lower_back", "barbell", "2"],
  ["Front squat", "quads", "glutes abs", "barbell", "2"],
  ["Goblet squat", "quads", "glutes", "dumbbell"],
  ["Kettlebell goblet squat", "quads", "glutes", "kettlebell"],
  ["Double kettlebell front squat", "quads", "glutes abs", "kettlebell", "2"],
  ["Kettlebell thruster", "quads", "front_delts glutes triceps", "kettlebell", "2"],
  ["Smith machine squat", "quads", "glutes", "machine"],
  ["Hack squat", "quads", "glutes", "machine"],
  ["Leg press", "quads", "glutes hamstrings", "machine"],
  ["Leg extension", "quads", "", "machine"],
  ["Bulgarian split squat", "quads", "glutes hamstrings", "dumbbell"],
  ["Lunge", "quads", "glutes hamstrings", "dumbbell"],
  ["Walking lunge", "quads", "glutes hamstrings", "dumbbell"],
  ["Reverse lunge", "quads", "glutes hamstrings", "dumbbell"],
  ["Kettlebell reverse lunge", "quads", "glutes hamstrings", "kettlebell"],
  ["Step-up", "quads", "glutes", "dumbbell"],
  ["Band squat", "quads", "glutes", "band"],
  ["Band split squat", "quads", "glutes", "band"],
  ["Bodyweight squat", "quads", "glutes", "bodyweight"],
  ["Jump squat", "quads", "glutes calves", "bodyweight"],
  ["Split squat", "quads", "glutes", "bodyweight"],
  ["Bodyweight lunge", "quads", "glutes hamstrings", "bodyweight"],
  ["Bodyweight Bulgarian split squat", "quads", "glutes hamstrings", "bodyweight"],
  ["Bodyweight step-up", "quads", "glutes", "bodyweight"],
  ["Box jump", "quads", "glutes calves", "bodyweight"],
  ["Burpee", "quads", "chest front_delts abs", "bodyweight"],
  ["Cossack squat", "quads", "adductors glutes", "bodyweight", "2"],
  ["Ring-assisted pistol squat", "quads", "glutes", "rings", "2"],
  ["Pistol squat", "quads", "glutes", "bodyweight", "3"],
  ["Wall sit", "quads", "glutes", "bodyweight", "t"],

  // ── Legs: hamstrings ────────────────────────────────────────────────
  ["Romanian deadlift", "hamstrings", "glutes lower_back", "barbell", "2"],
  ["Stiff-leg deadlift", "hamstrings", "glutes lower_back", "barbell", "2"],
  ["Good morning", "hamstrings", "glutes lower_back", "barbell", "2"],
  ["Dumbbell Romanian deadlift", "hamstrings", "glutes lower_back", "dumbbell"],
  ["Single-leg Romanian deadlift", "hamstrings", "glutes", "dumbbell"],
  ["Kettlebell deadlift", "hamstrings", "glutes lower_back", "kettlebell"],
  ["Single-leg kettlebell deadlift", "hamstrings", "glutes", "kettlebell"],
  ["Kettlebell swing", "hamstrings", "glutes lower_back", "kettlebell"],
  ["Single-arm kettlebell swing", "hamstrings", "glutes lower_back", "kettlebell", "2"],
  ["Kettlebell clean", "hamstrings", "glutes forearms", "kettlebell", "2"],
  ["Kettlebell snatch", "hamstrings", "glutes front_delts", "kettlebell", "3"],
  ["Leg curl", "hamstrings", "", "machine"],
  ["Seated leg curl", "hamstrings", "", "machine"],
  ["Band good morning", "hamstrings", "glutes lower_back", "band"],
  ["Band Romanian deadlift", "hamstrings", "glutes lower_back", "band"],
  ["Band leg curl", "hamstrings", "", "band"],
  ["Ring hamstring curl", "hamstrings", "glutes", "rings"],
  ["Hamstring walkout", "hamstrings", "glutes", "bodyweight"],
  ["Nordic curl", "hamstrings", "", "bodyweight", "3"],

  // ── Legs: glutes, inner thigh, calves ───────────────────────────────
  ["Hip thrust", "glutes", "hamstrings", "barbell", "b"],
  ["Sumo deadlift", "glutes", "quads hamstrings lower_back", "barbell", "2"],
  ["Dumbbell hip thrust", "glutes", "hamstrings", "dumbbell", "b"],
  ["Kettlebell sumo deadlift", "glutes", "quads hamstrings", "kettlebell"],
  ["Cable kickback", "glutes", "", "cable"],
  ["Cable pull-through", "glutes", "hamstrings", "cable"],
  ["Hip abduction", "glutes", "", "machine"],
  ["Band glute bridge", "glutes", "hamstrings", "band"],
  ["Band pull-through", "glutes", "hamstrings", "band"],
  ["Band glute kickback", "glutes", "", "band"],
  ["Band lateral walk", "glutes", "", "band"],
  ["Band clamshell", "glutes", "", "band"],
  ["Glute bridge", "glutes", "hamstrings", "bodyweight"],
  ["Single-leg glute bridge", "glutes", "hamstrings", "bodyweight"],
  ["Donkey kick", "glutes", "", "bodyweight"],
  ["Hip adduction", "adductors", "", "machine"],
  ["Copenhagen plank", "adductors", "obliques", "bodyweight", "t2"],
  ["Calf raise", "calves", "", "machine"],
  ["Seated calf raise", "calves", "", "machine"],
  ["Leg press calf raise", "calves", "", "machine"],
  ["Dumbbell calf raise", "calves", "", "dumbbell"],
  ["Kettlebell calf raise", "calves", "", "kettlebell"],
  ["Band calf raise", "calves", "", "band"],
  ["Bodyweight calf raise", "calves", "", "bodyweight"],
  ["Single-leg calf raise", "calves", "", "bodyweight"],

  // ── Core ────────────────────────────────────────────────────────────
  ["Plank", "abs", "obliques", "bodyweight", "t"],
  ["Hollow hold", "abs", "", "bodyweight", "t"],
  ["L-sit", "abs", "quads triceps", "bodyweight", "t2"],
  ["Bear crawl", "abs", "front_delts quads", "bodyweight", "t"],
  ["Dead bug", "abs", "", "bodyweight"],
  ["Bird dog", "abs", "lower_back glutes", "bodyweight"],
  ["Crunch", "abs", "", "bodyweight"],
  ["Bicycle crunch", "abs", "obliques", "bodyweight"],
  ["Sit-up", "abs", "", "bodyweight"],
  ["V-up", "abs", "", "bodyweight", "2"],
  ["Lying leg raise", "abs", "", "bodyweight"],
  ["Flutter kick", "abs", "", "bodyweight"],
  ["Mountain climber", "abs", "front_delts", "bodyweight"],
  ["Ab wheel rollout", "abs", "lats", "bodyweight", "2"],
  ["Dragon flag", "abs", "", "bodyweight", "3"],
  ["Hanging knee raise", "abs", "", "bar"],
  ["Hanging leg raise", "abs", "", "bar", "2"],
  ["Toes-to-bar", "abs", "lats", "bar", "3"],
  ["Ring plank", "abs", "obliques front_delts", "rings", "t2"],
  ["Ring knee tuck", "abs", "front_delts", "rings", "2"],
  ["Ring rollout", "abs", "lats front_delts", "rings", "2"],
  ["Ring L-sit", "abs", "quads triceps", "rings", "t3"],
  ["Cable crunch", "abs", "", "cable"],
  ["Band crunch", "abs", "", "band"],
  ["Band dead bug", "abs", "", "band"],
  ["Side plank", "obliques", "abs", "bodyweight", "t"],
  ["Russian twist", "obliques", "abs", "bodyweight"],
  ["Kettlebell Russian twist", "obliques", "abs", "kettlebell"],
  ["Kettlebell windmill", "obliques", "front_delts abs", "kettlebell", "2"],
  ["Suitcase carry", "obliques", "forearms abs", "kettlebell", "t"],
  ["Pallof press", "obliques", "abs", "cable"],
  ["Woodchop", "obliques", "abs", "cable"],
  ["Band Pallof press", "obliques", "abs", "band"],
  ["Band woodchop", "obliques", "abs", "band"],
];

export const CATALOG: Exercise[] = ENTRIES.map(([name, muscle, also, equipment, flags = ""]) => ({
  name,
  muscle,
  also: also ? (also.split(" ") as Muscle[]) : [],
  equipment,
  bench: flags.includes("b"),
  bodyweight: flags.includes("w") || UNLOADED.includes(equipment),
  timed: flags.includes("t"),
  level: flags.includes("3") ? 3 : flags.includes("2") ? 2 : 1,
}));

const BY_NAME = new Map(CATALOG.map((e) => [e.name.toLowerCase(), e]));

/** A row of the user's own exercises, as stored. */
export type CustomExerciseRow = {
  id: string;
  name: string;
  muscle: string;
  equipment: string;
  bodyweight: boolean;
  timed: boolean;
};

const isMuscle = (v: string): v is Muscle => v in MUSCLE_GROUP;
const isEquipment = (v: string): v is Equipment => (EQUIPMENT as string[]).includes(v);

export function fromCustom(row: CustomExerciseRow): Exercise {
  return {
    name: row.name,
    muscle: isMuscle(row.muscle) ? row.muscle : "abs",
    also: [],
    equipment: isEquipment(row.equipment) ? row.equipment : "bodyweight",
    bench: false,
    bodyweight: row.bodyweight,
    timed: row.timed,
    level: 1,
    customId: row.id,
  };
}

export const inCatalog = (name: string) => BY_NAME.has(name.trim().toLowerCase());

/** Looks a name up in the library, then in the user's own exercises. Null when it's in neither. */
export function findExercise(name: string, custom: CustomExerciseRow[] = []): Exercise | null {
  const key = name.trim().toLowerCase();
  const builtIn = BY_NAME.get(key);
  if (builtIn) return builtIn;
  const own = custom.find((c) => c.name.toLowerCase() === key);
  return own ? fromCustom(own) : null;
}

/** "Chest · Barbell" */
export const describeExercise = (e: Exercise) =>
  `${MUSCLE_LABEL[e.muscle]} · ${EQUIPMENT_LABEL[e.equipment]}${e.timed ? " · Timed" : ""}`;

/** What one set is worth: 1 to the main muscle, 0.5 to each helper. */
export function muscleCredit(e: Exercise): Partial<Record<Muscle, number>> {
  const credit: Partial<Record<Muscle, number>> = { [e.muscle]: 1 };
  for (const m of e.also) if (m !== e.muscle) credit[m] = 0.5;
  return credit;
}

/** The same per group. A group never gets more than 1 from a single set. */
export function groupCredit(e: Exercise): Partial<Record<Group, number>> {
  const credit: Partial<Record<Group, number>> = {};
  for (const [muscle, value] of Object.entries(muscleCredit(e)) as [Muscle, number][]) {
    const group = MUSCLE_GROUP[muscle];
    credit[group] = Math.max(credit[group] ?? 0, value);
  }
  return credit;
}

export const emptyGroups = (): Record<Group, number> => ({
  back: 0,
  chest: 0,
  core: 0,
  shoulders: 0,
  arms: 0,
  legs: 0,
});

/** "7", "3.5" */
export const formatSets = (n: number) => String(Math.round(n * 10) / 10);
