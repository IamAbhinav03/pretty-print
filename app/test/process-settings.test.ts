import { describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS, settingsFromPreset, toBambuOverrides, type PrintSettings } from "@shared/print-settings";

describe("settingsFromPreset", () => {
  it("is the reverse of toBambuOverrides", () => {
    const all: PrintSettings[] = [
      { wallLoops: 4, topShells: 6, bottomShells: 5, infillDensity: 40, infillPattern: "gyroid", support: "tree", supportAngle: 45, supportBuildPlateOnly: true, brim: "outer_only", brimWidth: 8, raftLayers: 2 },
      { ...DEFAULT_SETTINGS, support: "auto" },
      { ...DEFAULT_SETTINGS, support: "painted" },
      { ...DEFAULT_SETTINGS, support: "painted-tree" },
      DEFAULT_SETTINGS,
    ];
    for (const s of all) expect(settingsFromPreset(toBambuOverrides(s))).toEqual(s);
  });

  it("falls back to the defaults for what is missing or unreadable", () => {
    expect(settingsFromPreset({})).toEqual(DEFAULT_SETTINGS);
    expect(settingsFromPreset({ wall_loops: "lots", sparse_infill_density: "", brim_type: "weird" })).toEqual(DEFAULT_SETTINGS);
  });

  it("reads one-item lists, other slicers' names and manual tree supports", () => {
    const s = settingsFromPreset({ wall_loops: ["3"], sparse_infill_pattern: "rectilinear", enable_support: "1", support_type: "tree(manual)", brim_type: "outer_and_inner", sparse_infill_density: "20%" });
    expect(s).toMatchObject({ wallLoops: 3, infillPattern: "zig-zag", support: "painted-tree", brim: "outer_only", infillDensity: 20 });
    expect(settingsFromPreset({ enable_support: "1", support_type: "normal(manual)" }).support).toBe("painted");
    expect(settingsFromPreset({ enable_support: "1", support_type: "tree(hybrid)" }).support).toBe("tree");
    expect(toBambuOverrides({ ...DEFAULT_SETTINGS, support: "painted-tree" })).toMatchObject({ enable_support: "1", support_type: "tree(manual)" });
  });
});
