import { describe, expect, it } from "vitest";

import {
  HOLDING_PLATE_STATUSES,
  JOB_STATUS_LABEL,
  addCounts,
  groupByFilament,
  jobStatus,
  matchesFilter,
  partCounts,
  queuePlaces,
  type Counts,
} from "@shared/progress";
import type { PlateStatus } from "@shared/status";

const counts = (quantity: number, statuses: PlateStatus[]) => partCounts(quantity, statuses);

describe("part counts", () => {
  it("counts every copy as waiting until it is on a plate", () => {
    expect(counts(4, [])).toEqual({ printed: 0, printing: 0, planned: 0, waiting: 4, total: 4 });
  });
  it("puts copies on slicing and ready plates as planned", () => {
    expect(counts(5, ["slicing", "ready", "ready"])).toMatchObject({ planned: 3, waiting: 2 });
  });
  it("puts copies being sent or printing as printing", () => {
    expect(counts(3, ["sending", "printing"])).toMatchObject({ printing: 2, waiting: 1 });
  });
  it("counts printed copies", () => {
    expect(counts(2, ["printed", "printed"])).toMatchObject({ printed: 2, waiting: 0 });
  });
  it("gives copies on failed or taken-apart plates back to waiting", () => {
    expect(counts(3, ["failed", "cancelled", "failed"])).toEqual({ printed: 0, printing: 0, planned: 0, waiting: 3, total: 3 });
  });
  it("never waits for less than nothing when there are more copies than asked for", () => {
    expect(counts(1, ["printed", "ready"])).toMatchObject({ waiting: 0, printed: 1, planned: 1 });
  });
  it("holds copies only on plates that count", () => {
    expect(HOLDING_PLATE_STATUSES.sort()).toEqual(["printed", "printing", "ready", "sending", "slicing"]);
  });
  it("adds parts together", () => {
    expect(addCounts([counts(2, ["printed"]), counts(3, ["ready"])])).toEqual({ printed: 1, printing: 0, planned: 1, waiting: 3, total: 5 });
  });
});

describe("job status", () => {
  const c = (o: Partial<Counts>): Counts => ({ printed: 0, printing: 0, planned: 0, waiting: 0, total: 0, ...o });
  it.each([
    ["queued", c({ waiting: 4, total: 4 })],
    ["partly_planned", c({ planned: 1, waiting: 3, total: 4 })],
    ["planned", c({ planned: 4, total: 4 })],
    ["printing", c({ printing: 1, planned: 1, printed: 1, waiting: 1, total: 4 })],
    ["partly_printed", c({ printed: 2, waiting: 2, total: 4 })],
    ["partly_printed", c({ printed: 2, planned: 2, total: 4 })],
    ["done", c({ printed: 4, total: 4 })],
  ] as const)("is %s", (status, value) => {
    expect(jobStatus("active", value)).toBe(status);
  });
  it("follows what the admins decided first", () => {
    const anything = c({ printed: 1, waiting: 1, total: 2 });
    expect(jobStatus("sent_back", anything)).toBe("sent_back");
    expect(jobStatus("withdrawn", anything)).toBe("withdrawn");
    expect(jobStatus("done", anything)).toBe("done");
  });
  it("has a word for every status", () => {
    expect(Object.values(JOB_STATUS_LABEL)).toEqual(["In queue", "Partly planned", "On a plate", "Printing", "Partly printed", "Done", "Sent back", "Withdrawn"]);
  });
  it("shows queued and partly planned jobs under In review", () => {
    expect(matchesFilter("queued", "in_review")).toBe(true);
    expect(matchesFilter("partly_planned", "in_review")).toBe(true);
    expect(matchesFilter("planned", "in_review")).toBe(false);
    expect(matchesFilter("withdrawn", "all")).toBe(true);
  });
});

describe("queue places", () => {
  const job = (id: string, daysAgo: number, waiting: number, state: "active" | "sent_back" = "active") => ({
    id,
    code: `J-${id}`,
    state,
    createdAt: new Date(Date.UTC(2026, 11, 20) - daysAgo * 86_400_000),
    counts: { printed: 0, printing: 0, planned: 0, waiting, total: Math.max(1, waiting) },
  });
  it("lines up waiting jobs oldest first", () => {
    const places = queuePlaces([job("C", 1, 2), job("A", 3, 1), job("B", 2, 5)]);
    expect([...places]).toEqual([
      ["A", 1],
      ["B", 2],
      ["C", 3],
    ]);
  });
  it("leaves out jobs with nothing waiting, and jobs that are not active", () => {
    const places = queuePlaces([job("A", 3, 0), job("B", 2, 1, "sent_back"), job("C", 1, 1)]);
    expect([...places]).toEqual([["C", 1]]);
  });
  it("breaks ties by code, so the order never flickers", () => {
    const places = queuePlaces([job("B", 1, 1), job("A", 1, 1)]);
    expect(places.get("A")).toBe(1);
    expect(places.get("B")).toBe(2);
  });
});

describe("grouping by filament", () => {
  it("puts parts of one material and colour together, in the order they came", () => {
    const groups = groupByFilament([
      { id: 1, material: "PLA", colourName: "Black" },
      { id: 2, material: "PETG", colourName: "White" },
      { id: 3, material: "PLA", colourName: "Black" },
      { id: 4, material: "PLA", colourName: "White" },
    ]);
    expect(groups.map((g) => [g.key, g.parts.map((p) => p.id)])).toEqual([
      ["PLA·Black", [1, 3]],
      ["PETG·White", [2]],
      ["PLA·White", [4]],
    ]);
  });
});
