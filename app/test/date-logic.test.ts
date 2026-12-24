/** The date picker's days: local "YYYY-MM-DD", Monday weeks, month steps that stay in the month. */
import { describe, expect, it } from "vitest";

import { addDays, addMonths, clampDay, isDay, monthGrid, weekStart } from "@client/ui/date-logic";

describe("days", () => {
  it("steps across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
  });

  it("keeps a month step inside the month", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonths("2026-03-15", -12)).toBe("2025-03-15");
  });

  it("starts weeks on Monday and fills six of them", () => {
    const grid = monthGrid("2026-12-24");
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe("2026-11-30"); // the Monday before 1 Dec (a Tuesday)
    expect(grid).toContain("2026-12-31");
    expect(weekStart("2026-12-27")).toBe("2026-12-21"); // a Sunday
  });

  it("clamps to the allowed days and checks the format", () => {
    expect(clampDay("2026-12-30", null, "2026-12-24")).toBe("2026-12-24");
    expect(clampDay("2024-01-01", "2024-01-23")).toBe("2024-01-23");
    expect(isDay("2026-02-28")).toBe(true);
    expect(isDay("26-2-28")).toBe(false);
  });
});
