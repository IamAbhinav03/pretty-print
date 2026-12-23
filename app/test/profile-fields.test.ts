/** The profile editor's values: per-extruder arrays keep their shape, and Save sends only what differs. */
import { describe, expect, it } from "vitest";

import { diffOverrides, fieldsOf, isNumberText, isSplit, sameValue, writeAll, writeAt } from "@shared/profile-fields";

describe("profile values", () => {
  it("write one value to every extruder, in the shape it had", () => {
    expect(writeAll(["220", "220"], "230")).toEqual(["230", "230"]);
    expect(writeAll("220", "230")).toBe("230");
    expect(writeAt(["220", "225"], 1, "230")).toEqual(["220", "230"]);
  });
  it("split only arrays whose elements differ", () => {
    expect(isSplit(["220", "220"])).toBe(false);
    expect(isSplit(["220", "225"])).toBe(true);
    expect(isSplit("220")).toBe(false);
  });
  it("compare shape as well as contents", () => {
    expect(sameValue(["220"], "220")).toBe(false);
    expect(sameValue(["220"], ["220"])).toBe(true);
  });
  it("send only keys that differ from what is inherited", () => {
    expect(diffOverrides({ a: ["1"], b: "2" }, { a: ["1"], b: "3", c: "4" })).toEqual({ b: "3", c: "4" });
  });
  it("take numbers, percentages and nil", () => {
    expect(["0.02", "15%", "nil", "-1", ".5"].every(isNumberText)).toBe(true);
    expect(isNumberText("abc")).toBe(false);
  });
  it("show curated fields the preset sets, the rest under Others, and never bookkeeping keys", () => {
    const fields = fieldsOf("filament", ["nozzle_temperature", "inherits", "filament_start_gcode", "chamber_temperature"]);
    expect(fields.map((f) => [f.key, f.tab])).toEqual([
      ["nozzle_temperature", "Filament"],
      ["chamber_temperature", "Filament"],
      ["filament_start_gcode", "Others"],
    ]);
  });
});
