import { describe, expect, it } from "vitest";
import { servingOf, servingsEntry } from "@/components/diet/Nutrition";
import { readFacts } from "@/lib/food";
import { monthEnd, monthPeriod, reviewDue, reviewNow } from "@/lib/monthReview";

describe("month review", () => {
  it("knows the last day of a month, leap years included", () => {
    expect(monthEnd("2026-12-05")).toBe("2026-12-31");
    expect(monthEnd("2027-02-10")).toBe("2027-02-28");
    expect(monthEnd("2028-02-10")).toBe("2028-02-29");
  });

  it("is due on the last day of the month", () => {
    expect(reviewDue("2026-12-31")).toBe("2026-12");
    expect(reviewDue("2027-02-28")).toBe("2027-02");
    expect(reviewDue("2026-12-30")).toBeNull();
    expect(reviewDue("2027-01-15")).toBeNull();
  });

  it("still covers the month just ended for the first three days of the next", () => {
    expect(reviewDue("2027-01-01")).toBe("2026-12");
    expect(reviewDue("2027-01-03")).toBe("2026-12");
    expect(reviewDue("2027-01-04")).toBeNull();
    expect(reviewDue("2027-03-02")).toBe("2027-02");
  });

  it("asked for by hand, shows this month so far once the days of grace are over", () => {
    expect(reviewNow("2027-01-15")).toBe("2027-01");
    expect(reviewNow("2027-01-02")).toBe("2026-12");
  });

  it("stops a month that isn't over at today", () => {
    expect(monthPeriod("2027-01", "2027-01-15")).toMatchObject({ from: "2027-01-01", to: "2027-01-15", days: 15 });
    expect(monthPeriod("2026-12", "2027-01-02")).toMatchObject({ from: "2026-12-01", to: "2026-12-31", days: 31 });
  });
});

describe("servings of a food", () => {
  const serving = { calories: 94, protein: 4, carbs: 3, fat: 8, facts: { grams: 16, fiber: 1, sugar: 1, sodium: 73 } };

  it("scales every number with the amount", () => {
    expect(servingsEntry("Peanut butter", null, serving, 2)).toEqual({
      name: "Peanut butter",
      thumb: null,
      calories: 188,
      protein: 8,
      carbs: 6,
      fat: 16,
      facts: { servings: 2, grams: 32, fiber: 2, sugar: 2, sodium: 146 },
    });
  });

  it("splits a logged entry back into the serving it was made from", () => {
    const logged = servingsEntry("Peanut butter", null, serving, 2);
    const back = servingOf(logged, readFacts(logged.facts));
    expect(back.servings).toBe(2);
    expect(back.serving).toEqual(serving);
  });

  it("treats an entry with nothing recorded as one serving", () => {
    const back = servingOf({ calories: 500, protein: 30, carbs: 40, fat: 20 }, null);
    expect(back).toEqual({ servings: 1, serving: { calories: 500, protein: 30, carbs: 40, fat: 20, facts: null } });
  });

  it("keeps a protein-only entry without calories", () => {
    expect(servingOf({ calories: null, protein: 25, carbs: 0, fat: 0 }, null).serving.calories).toBeNull();
  });
});

describe("stored food facts", () => {
  it("keeps only sane numbers", () => {
    expect(readFacts({ grams: 120, fiber: -1, sugar: "4", sodium: 300, other: 1 })).toEqual({ grams: 120, sodium: 300 });
    expect(readFacts(null)).toBeNull();
    expect(readFacts([])).toBeNull();
    expect(readFacts({})).toBeNull();
  });
});
