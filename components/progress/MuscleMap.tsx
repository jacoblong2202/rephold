"use client";

import { ChevronDown } from "@/components/ui/icons";
import { useState } from "react";
import { RollingNumber } from "@/components/ui/motion";
import { cn } from "@/lib/cn";
import { formatSets, MUSCLE_LABEL, type Muscle } from "@/lib/exercises";
import { haptic } from "@/lib/haptics";
import type { Period } from "@/lib/overview";
import type { Balance } from "@/lib/progress";

/** A part of the body drawn on the map. The three heads of the shoulder are one shape. */
type Region = Exclude<Muscle, "front_delts" | "side_delts" | "rear_delts"> | "shoulders";

const REGION_LABEL: Record<Region, string> = { ...MUSCLE_LABEL, shoulders: "Shoulders" };
const REGION_MUSCLES: Partial<Record<Region, Muscle[]>> = { shoulders: ["front_delts", "side_delts", "rear_delts"] };
/** Head to toe, the order the map warms up in and the order untrained muscles are named. */
const REGIONS: Region[] = [
  "traps",
  "shoulders",
  "chest",
  "upper_back",
  "lats",
  "biceps",
  "triceps",
  "forearms",
  "abs",
  "obliques",
  "lower_back",
  "glutes",
  "quads",
  "adductors",
  "hamstrings",
  "calves",
];

// One half of the body, from the centre line out. Each figure draws it twice, the second time mirrored.
const BODY =
  "M80 34L87 34C88 43 94 49 104 54C116 57 122 66 123 79C125 92 128 101 130 112C133 126 135 138 136 150C139 157 139 166 136 171C131 173 128 167 127 158C124 148 119 136 116 124C113 114 111 104 109 94C109 106 105 118 104 130C104 142 109 152 110 166C111 188 108 204 105 218C108 236 107 252 103 270C100 284 99 292 100 302C105 308 105 313 97 314C90 314 88 308 89 300C87 284 86 268 86 252C86 240 87 228 86 216C85 200 84 186 80 172Z";
const DELT = "M103 56C114 55 122 64 121 79C115 78 110 72 107 66C105 62 103 59 103 56Z";
const UPPER_ARM = "M111 78C115 82 119 83 122 83C125 92 126 100 125 108C121 110 117 108 115 104C112 96 110 86 111 78Z";
const FOREARM = "M116 111C120 114 125 114 128 113C131 124 133 136 134 148C131 151 129 150 127 147C122 136 117 124 116 111Z";

const FRONT: [Region, string][] = [
  // The slope from the side of the neck down to the shoulder.
  ["traps", "M84.5 37C86.5 45 93 50.5 103.5 54C97 56.5 90 57 83.5 56Z"],
  ["shoulders", DELT],
  ["chest", "M82 59C89 57.5 96 57.5 100 59C103 64 106 69 108 74C106 84 96 88 82 84Z"],
  ["biceps", UPPER_ARM],
  ["forearms", FOREARM],
  ["abs", "M82 88C86 90 90 90 93 89L93 101L82 102Z"],
  ["abs", "M82 105L93 104L93 117L82 118Z"],
  ["abs", "M82 121L93 120C93 134 88 146 82 154Z"],
  ["obliques", "M96 90C101 88 105 85 107 82C107 94 104 108 102 120C102 128 102 134 103 140C99 138 96 132 96 124Z"],
  ["quads", "M104 148C109 160 110 186 104 212C100 214 97 210 96 204C94 184 97 164 104 148Z"],
  ["adductors", "M83 168C88 166 94 160 99 152C94 170 92 188 94 208C91 214 88 214 87 210C86 196 85 182 83 168Z"],
  ["calves", "M103 224C107 236 105 254 100 272C97 262 96 240 98 226C100 223 102 222 103 224Z"],
  ["calves", "M88 226C91 226 94 228 95 232C96 250 95 268 93 284C90 268 88 246 88 226Z"],
];
const BACK: [Region, string][] = [
  // The whole kite: up the neck, out to the shoulder, and down to a point between the shoulder blades.
  ["traps", "M81 35L86.5 35.5C88 44 94 50 103.5 54C97 60 92 66 89 76C87 84 84 92 81 98Z"],
  ["shoulders", DELT],
  ["triceps", UPPER_ARM],
  ["forearms", FOREARM],
  ["upper_back", "M92 70C96 63 101 60 104 60C107 66 109 70 110 75C104 80 97 80 91 78Z"],
  ["lats", "M90 81C97 84 104 83 109 79C109 94 105 108 100 120C94 116 86 108 83 100C86 94 88 88 90 81Z"],
  ["lower_back", "M82 104C88 112 94 118 100 123C100 130 100 134 101 138C94 138 87 142 82 150Z"],
  ["glutes", "M82 153C88 144 97 141 103 143C109 152 110 164 107 171C99 177 88 177 82 172Z"],
  ["hamstrings", "M97 180C102 179 106 177 108 175C109 190 107 204 104 216C100 214 97 210 96 204Z"],
  ["hamstrings", "M84 178C88 180 92 181 95 180L93 206C92 212 89 214 87 212C86 200 85 188 84 178Z"],
  ["calves", "M97 222C101 220 104 221 104 224C107 238 105 252 101 262C97 262 95 250 96 236Z"],
  ["calves", "M88 222C91 220 94 221 95 224C95 238 95 250 93 264C89 262 86 244 88 222Z"],
];
const sides = (x: number) => [`translate(${x} 0)`, `translate(${x + 160} 0) scale(-1 1)`];

// Dim to bright in the training colour: brighter means more sets.
const SHADES = ["#34363f", "#75483b", "#c25f3e", "#ff8a5c", "#ffd9c9"];
/** How many muscles are listed before the rest fold away. */
const LISTED = 6;

const setsWord = (n: number) => `${formatSets(n)} ${formatSets(n) === "1" ? "set" : "sets"}`;
const listOf = (words: string[]) =>
  words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

/**
 * Where the work went: the body from the front and the back, each muscle brighter the more
 * sets it had. Tapping a muscle, or its row underneath, puts its number at the top.
 */
export function MuscleMap({
  balance,
  period,
  onTag,
}: {
  balance: Balance;
  period: Period;
  /** Sets the muscle of an exercise that has none. */
  onTag: (name: string) => void;
}) {
  const setsIn = (which: "current" | "previous", region: Region) =>
    (REGION_MUSCLES[region] ?? [region as Muscle]).reduce((sum, m) => sum + (balance.muscles[which][m] ?? 0), 0);
  const sets = Object.fromEntries(REGIONS.map((r) => [r, setsIn("current", r)])) as Record<Region, number>;
  const trained = REGIONS.filter((r) => sets[r] > 0).sort((a, b) => sets[b] - sets[a]);
  const untrained = REGIONS.filter((r) => sets[r] === 0);
  const [picked, setPicked] = useState<Region | null>(null);
  const [all, setAll] = useState(false);
  const listed = all ? trained : trained.slice(0, LISTED);
  // Against the same stretch before this one. Halves are real: a helper muscle earns half a set.
  const moved = (region: Region) => Math.round((sets[region] - setsIn("previous", region)) * 2) / 2;
  // With nothing logged in the stretch before, every muscle would read as a gain, so the column is left off.
  const hadBefore = REGIONS.some((region) => setsIn("previous", region) > 0);
  const slipped = trained
    .map((region) => ({ region, by: moved(region) }))
    .filter((m) => m.by <= -1)
    .sort((a, b) => a.by - b.by)[0];
  const lower = (region: Region) => REGION_LABEL[region].toLowerCase();
  const leads = trained.slice(0, 2).map(lower);
  const summary = [
    leads.length === 0
      ? null
      : `${leads[0][0].toUpperCase()}${leads[0].slice(1)}${leads[1] ? ` and ${leads[1]} lead` : " leads"}.`,
    slipped
      ? `${REGION_LABEL[slipped.region]} slipped, down ${setsWord(-slipped.by)} on the ${period.days} days before.`
      : null,
  ]
    .filter(Boolean)
    .join(" ");
  const sel = picked ?? trained[0] ?? "chest";
  const top = Math.max(...trained.map((r) => sets[r]), 1);

  // The brightest shade is five sets a week, so the same colours mean the same effort in any range.
  const weeks = Math.max(period.days / 7, 1);
  const brightest = Math.round(5 * weeks);
  const shade = (n: number) => {
    const perWeek = n / weeks;
    return SHADES[perWeek >= 5 ? 4 : perWeek >= 3 ? 3 : perWeek >= 1.5 ? 2 : n > 0 ? 1 : 0];
  };
  const pick = (region: Region) => {
    if (region !== sel) haptic("selection");
    setPicked(region);
  };

  const figure = (shapes: [Region, string][], x: number) =>
    sides(x).map((transform) => (
      <g key={transform} transform={transform}>
        {shapes.map(([region, d], i) => (
          <path
            key={i}
            d={d}
            onClick={() => pick(region)}
            className="heat-in cursor-pointer"
            style={{
              fill: shade(sets[region]),
              stroke: region === sel ? "#ffffff" : "transparent",
              transition: "fill 300ms ease, stroke 200ms ease",
              animationDelay: `${120 + REGIONS.indexOf(region) * 45}ms`,
            }}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        ))}
      </g>
    ));

  const before = setsIn("previous", sel);

  return (
    <section aria-label="Sets by muscle" className="rounded-[24px] bg-white/[0.05] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="eyebrow">Sets by muscle</h3>
        <p className="text-caption text-ink-2">tap a muscle</p>
      </div>
      <div aria-live="polite" className="flex flex-col items-center pt-5">
        <span className="num hero-in text-[5.5rem] leading-[4.625rem]">
          <RollingNumber value={Math.round(sets[sel] * 10) / 10} />
        </span>
        <span className="mt-2.5 text-[0.9375rem] leading-5 text-ink-2">
          {REGION_LABEL[sel].toLowerCase()} {formatSets(sets[sel]) === "1" ? "set" : "sets"}
          <span className="text-ink-3"> · {formatSets(before)} before</span>
        </span>
      </div>

      <svg
        viewBox="0 0 342 322"
        role="img"
        aria-label="Muscle heat map, front and back. Brighter muscles had more sets."
        className="mx-auto mt-5 block w-full max-w-[342px]"
      >
        {[...sides(3), ...sides(179)].map((transform) => (
          <path key={transform} d={BODY} transform={transform} fill="#23252e" />
        ))}
        <ellipse cx="83" cy="19" rx="12.5" ry="16.5" fill="#2d3039" />
        <ellipse cx="259" cy="19" rx="12.5" ry="16.5" fill="#2d3039" />
        {figure(FRONT, 3)}
        {figure(BACK, 179)}
      </svg>

      <div className="mt-3.5 flex items-center justify-center gap-2.5 text-[0.8125rem] leading-[1.125rem] text-ink-2">
        <span>0</span>
        <span className="flex gap-1" aria-hidden="true">
          {SHADES.map((c) => (
            <span key={c} className="h-1.5 w-[26px] rounded-full" style={{ background: c }} />
          ))}
        </span>
        <span>{brightest}+ sets</span>
      </div>

      {trained.length > 0 ? (
        <ul className="mt-4 flex flex-col border-t border-line pt-1">
          {listed.map((region, i) => {
            const on = region === sel;
            const by = moved(region);
            return (
              <li key={region} className="row-in" style={{ animationDelay: `${200 + i * 40}ms` }}>
                <button
                  type="button"
                  onClick={() => pick(region)}
                  aria-pressed={on}
                  aria-label={`${REGION_LABEL[region]}: ${setsWord(sets[region])}${
                    hadBefore
                      ? `, ${by === 0 ? "level with" : `${by > 0 ? "up" : "down"} ${formatSets(Math.abs(by))} on`} the ${period.days} days before`
                      : ""
                  }`}
                  className="pressable flex h-12 w-full items-center gap-3.5 text-left"
                >
                  <span
                    className={cn(
                      "w-[92px] shrink-0 truncate text-[1rem] font-medium transition-colors duration-200",
                      on ? "text-white" : "text-[#c6c8cf]",
                    )}
                  >
                    {REGION_LABEL[region]}
                  </span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]" aria-hidden="true">
                    <span
                      className="fill-in block h-full rounded-full transition-[width] duration-500 ease-out-quint"
                      style={{ width: `${(sets[region] / top) * 100}%`, background: shade(sets[region]) }}
                    />
                  </span>
                  <span className="num w-9 shrink-0 text-right text-[1.1875rem]">{formatSets(sets[region])}</span>
                  {hadBefore ? (
                    <span
                      className={cn(
                        "w-10 shrink-0 text-right text-caption font-semibold",
                        by > 0 ? "text-[#ffc7b6]" : "text-ink-2",
                      )}
                      aria-hidden="true"
                    >
                      {by === 0 ? "Level" : `${by > 0 ? "+" : "−"}${formatSets(Math.abs(by))}`}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
          {trained.length > LISTED ? (
            <li className="border-t border-line">
              <button
                type="button"
                onClick={() => setAll((v) => !v)}
                aria-expanded={all}
                className="pressable flex h-12 w-full items-center justify-between text-callout font-medium text-ink-2"
              >
                {all ? "Show fewer" : `${trained.length - LISTED} more`}
                <ChevronDown
                  className={cn("size-[19px] transition-transform duration-300 ease-out-quint", all && "rotate-180")}
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
              </button>
            </li>
          ) : null}
        </ul>
      ) : (
        <p className="mt-5 text-center text-callout text-ink-2">No sets logged {period.phrase}.</p>
      )}

      {trained.length > 0 ? (
        <p className="mt-2.5 text-[0.875rem] leading-5 text-ink-2">
          {summary}
          {untrained.length > 0 ? ` Not trained: ${listOf(untrained.map(lower))}.` : ""}
        </p>
      ) : null}
      <p className="mt-2.5 text-caption text-ink-3">
        Working sets {period.phrase}, with a share for muscles that help. Tap a muscle to see its number.
      </p>

      {balance.untagged.size > 0 ? (
        <div className="mt-3 border-t border-line pt-3">
          <p className="text-callout text-ink-2">
            {balance.untagged.size === 1 ? "One exercise isn't" : `${balance.untagged.size} exercises aren't`} counted
            yet because {balance.untagged.size === 1 ? "it has" : "they have"} no muscle set.
          </p>
          <ul className="flex flex-wrap gap-2 pt-2">
            {[...balance.untagged.keys()].slice(0, 6).map((name) => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => onTag(name)}
                  className="round pressable inline-flex min-h-11 items-center rounded-full px-4 text-callout font-semibold"
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
