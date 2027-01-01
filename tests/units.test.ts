import { describe, expect, it } from "vitest";
import {
  asUnit,
  bandLabel,
  estimate1rm,
  formatNumber,
  formatSet,
  formatWeight,
  fromKg,
  heavier,
  toKg,
} from "@/lib/units";

describe("asUnit", () => {
  it("only reads 'lb' as pounds", () => {
    expect(asUnit("lb")).toBe("lb");
    expect(asUnit("kg")).toBe("kg");
    expect(asUnit(null)).toBe("kg");
    expect(asUnit(undefined)).toBe("kg");
    expect(asUnit("stone")).toBe("kg");
  });
});

describe("fromKg", () => {
  it("keeps kilograms, rounded to two places", () => {
    expect(fromKg(62.5, "kg")).toBe(62.5);
    expect(fromKg(61.234, "kg")).toBe(61.23);
    expect(fromKg(0, "kg")).toBe(0);
  });

  it("takes a numeric string, as the database can hand one back", () => {
    expect(fromKg("62.50" as unknown as number, "kg")).toBe(62.5);
  });

  it("snaps pounds to the nearest half", () => {
    expect(fromKg(61.23, "lb")).toBe(135);
    expect(fromKg(60, "lb")).toBe(132.5);
    expect(fromKg(100, "lb")).toBe(220.5);
    expect(fromKg(1, "lb")).toBe(2);
    expect(fromKg(0, "lb")).toBe(0);
  });
});

describe("toKg", () => {
  it("rounds kilograms to two places", () => {
    expect(toKg(62.5, "kg")).toBe(62.5);
    expect(toKg(62.506, "kg")).toBe(62.51);
  });

  it("turns pounds into kilograms", () => {
    expect(toKg(135, "lb")).toBe(61.23);
    expect(toKg(45, "lb")).toBe(20.41);
    expect(toKg(0, "lb")).toBe(0);
  });

  it("drifts by a tenth when 60 kg is read back off the screen in pounds", () => {
    expect(toKg(fromKg(60, "lb"), "lb")).toBe(60.1);
  });

  it("shows the same pounds again after a round trip", () => {
    for (const lb of [45, 95, 135, 185, 225, 315, 132.5]) {
      expect(fromKg(toKg(lb, "lb"), "lb")).toBe(lb);
    }
  });
});

describe("heavier", () => {
  it("does not call the same plates read back in pounds heavier", () => {
    expect(heavier(60.1, 60)).toBe(false);
    expect(heavier(60, 60)).toBe(false);
    expect(heavier(59, 60)).toBe(false);
  });

  it("calls a real step up heavier", () => {
    expect(heavier(60.25, 60)).toBe(true);
    expect(heavier(62.5, 60)).toBe(true);
    expect(heavier(20, 0)).toBe(true);
  });
});

describe("formatting", () => {
  it("formatNumber drops trailing zeros", () => {
    expect(formatNumber(62.5)).toBe("62.5");
    expect(formatNumber(135)).toBe("135");
    expect(formatNumber(62.504)).toBe("62.5");
  });

  it("formatWeight adds the unit", () => {
    expect(formatWeight(62.5, "kg")).toBe("62.5 kg");
    expect(formatWeight(61.23, "lb")).toBe("135 lb");
    expect(formatWeight(1000, "kg")).toBe("1,000 kg");
  });

  it("bandLabel names the five levels and nothing else", () => {
    expect(bandLabel(1)).toBe("Extra light");
    expect(bandLabel(5)).toBe("Extra heavy");
    expect(bandLabel(5, true)).toBe("X-heavy");
    expect(bandLabel(null)).toBeNull();
    expect(bandLabel(0)).toBeNull();
    expect(bandLabel(6)).toBeNull();
  });
});

describe("formatSet", () => {
  it("shows weight × reps", () => {
    expect(formatSet(60, 8, "kg")).toBe("60 × 8");
    expect(formatSet(62.5, 8, "kg")).toBe("62.5 × 8");
    expect(formatSet(61.23, 5, "lb")).toBe("135 × 5");
  });

  it("leaves the weight off a bodyweight set", () => {
    expect(formatSet(0, 12, "kg")).toBe("× 12");
  });

  it("reads timed holds in seconds", () => {
    expect(formatSet(0, 45, "kg", true)).toBe("45 s");
    expect(formatSet(20, 45, "kg", true)).toBe("20 × 45 s");
  });

  it("leads a band set with its band", () => {
    expect(formatSet(0, 12, "kg", false, 3)).toBe("Medium × 12");
    expect(formatSet(0, 30, "kg", true, 5)).toBe("X-heavy × 30 s");
  });

  it("prefers the weight to the band when both are set", () => {
    expect(formatSet(10, 12, "kg", false, 3)).toBe("10 × 12");
  });
});

describe("estimate1rm", () => {
  it("uses the Epley formula", () => {
    expect(estimate1rm(100, 30)).toBe(200);
    expect(estimate1rm(100, 10)).toBeCloseTo(133.33, 2);
    expect(estimate1rm(60, 8)).toBeCloseTo(76, 5);
  });

  it("is nothing without weight", () => {
    expect(estimate1rm(0, 12)).toBe(0);
  });

  it("gives a single a little over its weight (Epley has no special case for one rep)", () => {
    expect(estimate1rm(100, 1)).toBeCloseTo(103.33, 2);
  });
});
