import { describe, expect, it } from "vitest";

import { FILAMENTS, colourOf, filamentById } from "@shared/filaments";
import { copyMatrices } from "@shared/print-settings";
import { AUTO_CARRIES, PLATE_CARRIES, SETTABLE_JOB_STATUSES } from "@shared/status";

describe("filaments", () => {
  it("offers PLA, PETG, ABS and TPU, and no PLA+", () => {
    expect(FILAMENTS.map((f) => f.id)).toEqual(["PLA", "PETG", "ABS", "TPU"]);
  });
  it("reads old jobs that asked for PLA+ or anything as PLA", () => {
    expect(filamentById("PLA+")?.id).toBe("PLA");
    expect(filamentById("ANY")?.id).toBe("PLA");
    expect(filamentById(null)).toBeNull();
  });
  it("only knows a colour under a filament that has it", () => {
    expect(colourOf("PETG", "Blue")?.hex).toMatch(/^#/);
    expect(colourOf(null, "Blue")).toBeNull();
    expect(colourOf("PLA", "Any colour")).toBeNull();
  });
});

describe("statuses", () => {
  it("lets an admin set anything but slicing", () => {
    expect(SETTABLE_JOB_STATUSES).not.toContain("slicing");
    expect(SETTABLE_JOB_STATUSES).toHaveLength(6);
  });
  it("never moves a job out of the queue or a sent-back one behind an admin's back", () => {
    for (const carry of [...Object.values(PLATE_CARRIES), ...Object.values(AUTO_CARRIES)]) {
      expect(carry?.from).not.toContain("in_review");
      expect(carry?.from).not.toContain("rejected");
    }
  });
});

describe("copyMatrices", () => {
  const m = (x: number) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
  const paint = { enforce: [], block: [] };
  it("gives one matrix per copy", () => {
    expect(copyMatrices({ matrices: [m(1), m(2), m(3)], paint })).toHaveLength(3);
  });
  it("still reads plates from before copies had their own spots", () => {
    expect(copyMatrices({ matrix: m(5), paint })).toEqual([m(5)]);
  });
});
