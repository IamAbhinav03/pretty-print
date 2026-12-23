import { describe, expect, it } from "vitest";

import { FILAMENTS, colourOf, filamentById } from "@shared/filaments";
import { copyMatrices } from "@shared/print-settings";
import { EDITABLE_PLATE_STATUSES, SETTABLE_PLATE_STATUSES } from "@shared/status";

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

describe("plate statuses", () => {
  it("lets an admin set anything but slicing and sending", () => {
    expect(SETTABLE_PLATE_STATUSES).not.toContain("slicing");
    expect(SETTABLE_PLATE_STATUSES).not.toContain("sending");
  });
  it("lets every plate but a taken-apart one be edited", () => {
    expect(EDITABLE_PLATE_STATUSES).toEqual(["draft", "slicing", "ready", "failed", "sending", "printing", "printed"]);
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
