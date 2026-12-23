/** The colour each macro wears wherever it shows up. Calories keep the accent. */
export const MACRO_TONE = {
  protein: { bar: "bg-protein", text: "text-protein", tile: "border-protein/30 bg-protein/12" },
  carbs: { bar: "bg-carbs", text: "text-carbs", tile: "border-carbs/30 bg-carbs/12" },
  fat: { bar: "bg-fat", text: "text-fat", tile: "border-fat/30 bg-fat/12" },
} as const;

export type Macro = keyof typeof MACRO_TONE;
