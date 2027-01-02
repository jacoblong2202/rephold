import { describe, expect, it } from "vitest";
import {
  bestEfforts,
  bestOver,
  formatKm,
  formatPace,
  formatRunTime,
  metresBetween,
  paceOf,
  plannedRunsFor,
  recordsIn,
  routePath,
  thinRoute,
  weekRuns,
  type Point,
  type Run,
  type RunPlan,
} from "@/lib/run";

let n = 0;
const run = (patch: Partial<Run>): Run => ({
  id: `run-${++n}`,
  user_id: "u",
  date: "2026-06-10",
  started_at: "2026-06-10T07:00:00Z",
  completed_at: "2026-06-10T07:30:00Z",
  name: "Run",
  goal_km: null,
  goal_seconds: null,
  distance_m: 5000,
  duration_s: 1500,
  paused_s: 0,
  climb_m: null,
  splits: [],
  source: "gps",
  treadmill: false,
  effort: null,
  note: null,
  plan_id: null,
  created_at: "2026-06-10T07:30:00Z",
  ...patch,
});
const plan = (patch: Partial<RunPlan>): RunPlan => ({
  id: `plan-${++n}`,
  user_id: "u",
  kind: "easy",
  distance_km: 5,
  weekdays: [],
  created_at: "2026-06-01T00:00:00Z",
  ...patch,
});

describe("formatting", () => {
  it("writes pace, time and distance the way a watch does", () => {
    expect(formatPace(337)).toBe("5:37");
    expect(formatPace(299.6)).toBe("5:00");
    expect(formatPace(null)).toBe("–");
    expect(formatPace(Infinity)).toBe("–");
    expect(formatRunTime(1694)).toBe("28:14");
    expect(formatRunTime(3729)).toBe("1:02:09");
    expect(formatKm(3421)).toBe("3.42");
    expect(formatKm(12400, 1)).toBe("12.4");
  });

  it("has no pace until there is some distance", () => {
    expect(paceOf(0, 60)).toBeNull();
    expect(paceOf(5000, 1500)).toBe(300);
  });
});

describe("metresBetween", () => {
  it("measures a hundredth of a degree of latitude as about 1.1 km", () => {
    expect(metresBetween([51.5, -0.12], [51.51, -0.12])).toBeGreaterThan(1105);
    expect(metresBetween([51.5, -0.12], [51.51, -0.12])).toBeLessThan(1118);
    expect(metresBetween([51.5, -0.12], [51.5, -0.12])).toBe(0);
  });
});

describe("routes", () => {
  const line: Point[] = Array.from({ length: 2000 }, (_, i) => [51.5 + i * 0.00001, -0.12 + i * 0.00002]);

  it("thins a long line but keeps both ends", () => {
    const thin = thinRoute(line, 600);
    expect(thin.length).toBeLessThanOrEqual(601);
    expect(thin[0]).toEqual([51.5, -0.12]);
    expect(thin.at(-1)).toEqual([51.51999, -0.08002]);
  });

  it("draws inside its box, and not at all from one point", () => {
    expect(routePath([[51.5, -0.12]], 300, 200)).toBeNull();
    const path = routePath(line, 300, 200, 18)!;
    for (const [x, y] of [path.start, path.end]) {
      expect(x).toBeGreaterThanOrEqual(18 - 0.01);
      expect(x).toBeLessThanOrEqual(282 + 0.01);
      expect(y).toBeGreaterThanOrEqual(18 - 0.01);
      expect(y).toBeLessThanOrEqual(182 + 0.01);
    }
    // North is up: the line ends further north, so higher on the page.
    expect(path.end[1]).toBeLessThan(path.start[1]);
  });
});

describe("bests", () => {
  it("finds the fastest stretch of kilometres in a row", () => {
    const r = run({ distance_m: 5200, duration_s: 1560, splits: [320, 300, 290, 295, 310] });
    expect(bestOver(r, 1)).toBe(290);
    expect(bestOver(r, 5)).toBe(1515);
    expect(bestOver(r, 10)).toBeNull();
  });

  it("counts a run logged by hand at its average pace", () => {
    expect(bestOver(run({ distance_m: 10000, duration_s: 3000, source: "manual" }), 5)).toBe(1500);
  });

  it("calls a faster time a record only when there was one to beat", () => {
    const first = run({ started_at: "2026-06-01T07:00:00Z", date: "2026-06-01", splits: [300, 300, 300, 300, 300] });
    const second = run({ started_at: "2026-06-08T07:00:00Z", date: "2026-06-08", duration_s: 1450, splits: [290, 290, 290, 290, 290] });
    expect(recordsIn(first, [first, second])).toEqual([]);
    expect(recordsIn(second, [first, second])).toEqual([
      { km: 1, seconds: 290, beatBy: 10, previousDate: "2026-06-01" },
      { km: 5, seconds: 1450, beatBy: 50, previousDate: "2026-06-01" },
    ]);
    expect(bestEfforts([first, second]).map((b) => b.seconds)).toEqual([290, 1450]);
  });
});

describe("the week", () => {
  // Wednesday 10 June 2026: the week runs Monday 8 to Sunday 14.
  const plans = [plan({ weekdays: [1, 3], distance_km: 5 }), plan({ kind: "long", weekdays: [6], distance_km: 10 })];

  it("finds what is planned for a day", () => {
    expect(plannedRunsFor(plans, "2026-06-10")).toHaveLength(1);
    expect(plannedRunsFor(plans, "2026-06-11")).toHaveLength(0);
  });

  it("adds up this week only, a day at a time", () => {
    const week = weekRuns(
      [
        run({ date: "2026-06-07", distance_m: 9000 }),
        run({ date: "2026-06-08", distance_m: 5000, duration_s: 1500 }),
        run({ date: "2026-06-10", distance_m: 2400, duration_s: 800 }),
      ],
      plans,
      "2026-06-10",
    );
    expect(week).toMatchObject({ distanceM: 7400, seconds: 2300, done: 2, planned: 3, plannedKm: 20 });
    expect(week.perDay).toEqual([5000, 0, 2400, 0, 0, 0, 0]);
  });
});
