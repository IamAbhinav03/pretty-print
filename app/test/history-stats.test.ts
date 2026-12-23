/** The History stats: success rate, buckets by day and week, grams per material. */
import { describe, expect, it } from "vitest";

import { addDays, bucketSizeFor, dayIn, daysBetween, fillBuckets, gramsByType, noCounts, successRate, weekStart } from "@shared/history-stats";
import { niceMax } from "@client/pages/history/charts";

describe("success rate", () => {
  it("is printed over everything that ended, and nothing when none ended", () => {
    expect(successRate({ printed: 3, failed: 1, cancelled: 0 })).toBe(0.75);
    expect(successRate({ printed: 1, failed: 1, cancelled: 2 })).toBe(0.25);
    expect(successRate({ printed: 0, failed: 0, cancelled: 0 })).toBeNull();
    // Runs still going do not count either way.
    const counts = { ...noCounts(), printing: 4, printed: 2 };
    expect(successRate(counts)).toBe(1);
  });
});

describe("days and weeks", () => {
  it("reads the day in the makerspace's zone", () => {
    // 20:00 UTC on the 23rd is 01:30 on the 24th in India.
    expect(dayIn(new Date("2026-12-23T20:00:00Z"))).toBe("2026-12-24");
    expect(dayIn(new Date("2026-12-23T18:00:00Z"))).toBe("2026-12-23");
  });

  it("counts days and finds Mondays", () => {
    expect(daysBetween("2026-12-23", "2026-12-23")).toBe(1);
    expect(daysBetween("2026-02-27", "2026-03-02")).toBe(4);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(weekStart("2026-12-23")).toBe("2026-12-21"); // a Wednesday
    expect(weekStart("2026-12-21")).toBe("2026-12-21"); // a Monday
    expect(weekStart("2026-12-27")).toBe("2026-12-21"); // a Sunday
  });

  it("goes weekly past sixty days", () => {
    expect(bucketSizeFor("2026-11-01", "2026-12-30")).toBe("day"); // 60 days
    expect(bucketSizeFor("2026-11-01", "2026-12-31")).toBe("week"); // 61
  });

  it("fills every day, quiet ones at zero", () => {
    const b = fillBuckets(
      [
        { start: "2026-12-21", status: "printed", n: 2 },
        { start: "2026-12-21", status: "failed", n: 1 },
        { start: "2026-12-23", status: "printing", n: 1 },
        { start: "2027-01-05", status: "printed", n: 9 }, // outside the range: dropped
      ],
      "2026-12-21",
      "2026-12-23",
      "day",
    );
    expect(b.map((x) => x.start)).toEqual(["2026-12-21", "2026-12-22", "2026-12-23"]);
    expect(b[0]!.counts).toMatchObject({ printed: 2, failed: 1, printing: 0 });
    expect(Object.values(b[1]!.counts).every((n) => n === 0)).toBe(true);
    expect(b[2]!.counts.printing).toBe(1);
  });

  it("fills weeks from the Monday of the first, and takes a backwards range", () => {
    const b = fillBuckets([{ start: "2026-12-14", status: "printed", n: 3 }], "2027-01-01", "2026-12-16", "week");
    expect(b.map((x) => x.start)).toEqual(["2026-12-14", "2026-12-21", "2026-12-28"]);
    expect(b[0]!.counts.printed).toBe(3);
  });
});

describe("grams by material", () => {
  const f = (type: string | null, grams: number | null = null) => ({ type, colourHex: null, grams });

  it("uses grams used, else the estimate, split by each filament's own grams", () => {
    expect(gramsByType({ filaments: [f("PLA", 30), f("PETG", 10)], gramsUsed: 80, gramsEstimated: 40 })).toEqual([
      { type: "PLA", grams: 60 },
      { type: "PETG", grams: 20 },
    ]);
    expect(gramsByType({ filaments: [f("PLA")], gramsUsed: null, gramsEstimated: 12 })).toEqual([{ type: "PLA", grams: 12 }]);
  });

  it("splits evenly when some filaments have no grams, and calls a missing type Unknown", () => {
    expect(gramsByType({ filaments: [f("PLA", 5), f(null)], gramsUsed: null, gramsEstimated: 20 })).toEqual([
      { type: "PLA", grams: 10 },
      { type: "Unknown", grams: 10 },
    ]);
    expect(gramsByType({ filaments: [], gramsUsed: 7, gramsEstimated: null })).toEqual([{ type: "Unknown", grams: 7 }]);
  });

  it("falls back to the filaments' own grams, and skips runs with none", () => {
    expect(gramsByType({ filaments: [f("ABS", 4), f("ABS", 6)], gramsUsed: null, gramsEstimated: null })).toEqual([
      { type: "ABS", grams: 4 },
      { type: "ABS", grams: 6 },
    ]);
    expect(gramsByType({ filaments: [f("PLA")], gramsUsed: null, gramsEstimated: null })).toEqual([]);
  });
});

describe("axis top", () => {
  it("rounds up to a whole, even step", () => {
    expect([0, 1, 2, 3, 5, 7, 9, 11, 47, 130].map(niceMax)).toEqual([2, 2, 2, 4, 6, 8, 10, 20, 60, 200]);
  });
});
