import { describe, expect, it } from "vitest";

import {
  HOLDING_PLATE_STATUSES,
  JOB_FILTERS,
  JOB_FILTER_LABEL,
  JOB_FILTER_TABS,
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
    expect(HOLDING_PLATE_STATUSES.sort()).toEqual(["draft", "printed", "printing", "ready", "sending", "slicing"]);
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
    expect(jobStatus("rejected", anything)).toBe("rejected");
    expect(jobStatus("withdrawn", anything)).toBe("withdrawn");
    expect(jobStatus("done", anything)).toBe("done");
  });
  it("keeps a new print in review, whatever its copies, until an admin approves it", () => {
    expect(jobStatus("review", partCounts(3, []))).toBe("in_review");
    expect(jobStatus("rejected", partCounts(0, []))).toBe("rejected");
  });
  it("reads an old sent-back print as rejected", () => {
    expect(jobStatus("sent_back", partCounts(2, []))).toBe("rejected");
    expect(jobStatus("sent_back", c({ printed: 1, waiting: 1, total: 2 }))).toBe("rejected");
  });
  it("calls a withdrawn print cancelled", () => {
    expect(JOB_STATUS_LABEL.withdrawn).toBe("Cancelled");
  });
  it("never says a print is on a plate: anything not printing yet is in review or in the queue", () => {
    expect(new Set(Object.values(JOB_STATUS_LABEL))).toEqual(new Set(["In review", "In queue", "Printing", "Partly printed", "Done", "Rejected", "Cancelled"]));
    expect(JOB_STATUS_LABEL.planned).toBe("In queue");
    expect(JOB_STATUS_LABEL.partly_planned).toBe("In queue");
  });
  it("files prints under In review only before approval, and plated ones under In queue", () => {
    expect(matchesFilter("in_review", "in_review")).toBe(true);
    expect(matchesFilter("queued", "in_review")).toBe(false);
    expect(matchesFilter("planned", "in_queue")).toBe(true);
    expect(matchesFilter("partly_planned", "in_queue")).toBe(true);
    expect(matchesFilter("rejected", "rejected")).toBe(true);
    expect(matchesFilter("withdrawn", "all")).toBe(true);
  });
  it("counts partly printed as printing, and puts cancelled prints with the done ones", () => {
    expect(matchesFilter("printing", "printing")).toBe(true);
    expect(matchesFilter("partly_printed", "printing")).toBe(true);
    expect(matchesFilter("done", "done")).toBe(true);
    expect(matchesFilter("withdrawn", "done")).toBe(true);
    expect(matchesFilter("withdrawn", "rejected")).toBe(false);
    expect(matchesFilter("rejected", "done")).toBe(false);
  });
  it("has no tabs of its own for sent back, cancelled or partly printed", () => {
    expect([...JOB_FILTER_TABS]).toEqual(["in_review", "rejected", "in_queue", "printing", "done", "all"]);
    expect(JOB_FILTER_TABS.map((f) => JOB_FILTER_LABEL[f])).toEqual(["In review", "Rejected", "In queue", "Printing", "Completed", "All"]);
    expect(JOB_FILTERS).not.toContain("sent_back");
    expect(JOB_FILTERS).not.toContain("withdrawn");
    expect(JOB_FILTERS).not.toContain("partly_printed");
  });
  it("lists only jobs with copies to lay out for the plate builder", () => {
    expect(matchesFilter("queued", "waiting")).toBe(true);
    expect(matchesFilter("partly_planned", "waiting")).toBe(true);
    expect(matchesFilter("planned", "waiting")).toBe(false);
    expect(matchesFilter("in_review", "waiting")).toBe(false);
  });
});

describe("queue places", () => {
  const job = (id: string, daysAgo: number, waiting: number, state: "active" | "rejected" | "review" = "active", planned = 0) => ({
    id,
    code: `J-${id}`,
    state,
    createdAt: new Date(Date.UTC(2026, 11, 20) - daysAgo * 86_400_000),
    counts: { printed: 0, printing: 0, planned, waiting, total: Math.max(1, waiting + planned) },
  });
  it("lines up waiting jobs oldest first", () => {
    const places = queuePlaces([job("C", 1, 2), job("A", 3, 1), job("B", 2, 5)]);
    expect([...places]).toEqual([
      ["A", 1],
      ["B", 2],
      ["C", 3],
    ]);
  });
  it("leaves out jobs with nothing left to print, and jobs that are not approved", () => {
    const places = queuePlaces([job("A", 3, 0), job("B", 2, 1, "rejected"), job("D", 4, 2, "review"), job("C", 1, 1)]);
    expect([...places]).toEqual([["C", 1]]);
  });
  it("keeps jobs laid out on a plate in the line, at the front", () => {
    const places = queuePlaces([job("A", 3, 2), job("B", 1, 0, "active", 2), job("C", 2, 1, "active", 1)]);
    expect([...places]).toEqual([
      ["C", 1],
      ["B", 2],
      ["A", 3],
    ]);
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

describe("copies printed by hand", () => {
  it("count as printed and come off the waiting copies", () => {
    expect(partCounts(5, [], 2)).toEqual({ printed: 2, printing: 0, planned: 0, waiting: 3, total: 5 });
    expect(partCounts(5, ["printing", "draft"], 2)).toEqual({ printed: 2, printing: 1, planned: 1, waiting: 1, total: 5 });
  });

  it("add to the printed copies on plates, and never make waiting negative", () => {
    expect(partCounts(3, ["printed"], 1).printed).toBe(2);
    expect(partCounts(2, [], 5).waiting).toBe(0);
  });

  it("finish the job once every copy is printed", () => {
    expect(jobStatus("active", partCounts(2, ["printed"], 1))).toBe("done");
    expect(jobStatus("active", partCounts(2, ["printed"], 0))).toBe("partly_printed");
    expect(jobStatus("active", partCounts(3, [], 1))).toBe("partly_printed");
  });
});
