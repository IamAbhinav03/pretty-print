import { describe, expect, it } from "vitest";

import { COLOUR_REACH, isKnownColour, matchTray, nearestColour, trayLabel, type MatchProfile } from "../src/server/profile-match";
import { colourLabel, normaliseHex, profileColourFor } from "../src/shared/profile-colours";
import { copyName, resolveSlice, traySlicedWarning, uniqueName, type SliceProfile } from "../src/server/profile-resolve";

const pla: MatchProfile = { id: "a", name: "Bambu PLA Basic", filamentType: "PLA", filamentId: "GFA00", colours: [{ colourId: "black" }, { colourId: "red" }] };
const petg: MatchProfile = { id: "b", name: "Generic PETG", filamentType: "PETG", filamentId: "GFG99", colours: [{ colourId: "white" }] };
const pla2: MatchProfile = { id: "c", name: "eSUN PLA", filamentType: "PLA", filamentId: "GFL99", colours: [{ colourId: "blue" }] };

describe("nearestColour", () => {
  it("picks the closest of the colours, and gives up when none is near", () => {
    expect(nearestColour("#C12E1F", ["black", "red", "blue"])?.colourId).toBe("red");
    expect(nearestColour("#000000", ["black"])?.colourId).toBe("black");
    expect(nearestColour("#00FF00", ["black", "white"])).toBeNull();
    expect(nearestColour(null, ["red"])).toBeNull();
    expect(COLOUR_REACH).toBeGreaterThan(50);
  });
});

describe("matchTray", () => {
  it("prefers the admin's pick", () => {
    const m = matchTray({ type: "PLA", colour: "#000000", infoIdx: "GFA00" }, [pla, petg], { profileId: "b", colourId: "white" });
    expect(m).toEqual({ profileId: "b", profileName: "Generic PETG", colourId: "white", how: "picked" });
  });
  it("ignores a pick whose profile is gone", () => {
    expect(matchTray({ type: "PLA", colour: null, infoIdx: "GFA00" }, [pla], { profileId: "zzz", colourId: null })?.how).toBe("id");
  });
  it("matches by filament id, with the nearest colour", () => {
    const m = matchTray({ type: "PLA", colour: "#E00000", infoIdx: "GFA00" }, [petg, pla2, pla]);
    expect(m).toMatchObject({ profileId: "a", colourId: "red", how: "id" });
  });
  it("falls back to the material, taking the profile with the nearest colour", () => {
    const m = matchTray({ type: "PLA", colour: "#3b7dd8", infoIdx: "GFX" }, [pla, pla2]);
    expect(m).toMatchObject({ profileId: "c", colourId: "blue", how: "type" });
  });
  it("gives a null colour when none is near, and null when nothing fits", () => {
    expect(matchTray({ type: "PETG", colour: "#00FF00", infoIdx: null }, [petg])).toMatchObject({ colourId: null, how: "type" });
    expect(matchTray({ type: "ABS", colour: null, infoIdx: null }, [pla, petg])).toBeNull();
  });
  it("labels trays", () => {
    expect(trayLabel({ index: 5, unit: 1, slot: 1 })).toBe("AMS 2 · 2");
    expect(trayLabel({ index: 254, unit: -1, slot: 0 })).toBe("Spool");
    expect(trayLabel({ index: 128, unit: 128, slot: 0 })).toBe("AMS HT 1");
  });
});

describe("resolveSlice", () => {
  const processes: SliceProfile[] = [{ name: "Strong", base: "0.20mm Standard @BBL", overrides: { wall_loops: "6", sparse_infill_density: "15%" }, colours: [] }];
  const filaments: SliceProfile[] = [
    { name: "My PLA", base: "Bambu PLA Basic @BBL", overrides: { nozzle_temperature: ["215"], pressure_advance: "0.04" }, colours: [{ colourId: "red", overrides: { nozzle_temperature: ["225"] } }] },
  ];
  const base = { processes, filaments, plateOverrides: { wall_loops: "3" } };

  it("merges stock < profile < colour for filaments", () => {
    const r = resolveSlice({ ...base, processName: "Strong", filamentName: "My PLA", colourId: "red" });
    expect(r.filaments).toEqual(["Bambu PLA Basic @BBL"]);
    expect(r.filamentOverrides).toEqual([{ nozzle_temperature: ["225"], pressure_advance: "0.04" }]);
  });
  it("uses only the profile's values for a colour with none of its own", () => {
    const r = resolveSlice({ ...base, processName: "Strong", filamentName: "My PLA", colourId: "black" });
    expect(r.filamentOverrides).toEqual([{ nozzle_temperature: ["215"], pressure_advance: "0.04" }]);
  });
  it("lets the plate's settings win over the process profile", () => {
    const r = resolveSlice({ ...base, processName: "Strong", filamentName: "My PLA", colourId: null });
    expect(r.process).toBe("0.20mm Standard @BBL");
    expect(r.overrides).toEqual({ wall_loops: "3", sparse_infill_density: "15%" });
  });
  it("keeps stock names as they are when no profile has the name", () => {
    const r = resolveSlice({ ...base, processName: "0.16mm Optimal @BBL", filamentName: "Generic PLA", colourId: "red" });
    expect(r).toEqual({ process: "0.16mm Optimal @BBL", overrides: { wall_loops: "3" }, filaments: ["Generic PLA"], filamentOverrides: [{}] });
  });
});

describe("custom colours", () => {
  it("normalises hex codes and knows palette ids and hex ids", () => {
    expect(normaliseHex("1a2b3c")).toBe("#1A2B3C");
    expect(normaliseHex(" #1A2b3C ")).toBe("#1A2B3C");
    expect(normaliseHex("#12345")).toBeNull();
    expect(normaliseHex("red")).toBeNull();
    expect(isKnownColour("red")).toBe(true);
    expect(isKnownColour("#1A2B3C")).toBe(true);
    expect(isKnownColour("#1a2b3c")).toBe(false);
    expect(isKnownColour("teal")).toBe(false);
    expect(colourLabel("#1A2B3C", "Galaxy Black")).toBe("Galaxy Black");
    expect(colourLabel("#1A2B3C", null)).toBe("#1A2B3C");
    expect(colourLabel("red")).toBe("Red");
  });
  it("match a tray through the nearest colour", () => {
    const galaxy: MatchProfile = { ...pla, colours: [{ colourId: "#14141E" }, { colourId: "red" }] };
    expect(nearestColour("#101018", ["#14141E", "red"])?.colourId).toBe("#14141E");
    expect(matchTray({ type: "PLA", colour: "#101018", infoIdx: "GFA00" }, [galaxy])).toMatchObject({ colourId: "#14141E" });
  });
  it("stand in for a palette colour only when nothing exact is there, and only within reach", () => {
    expect(profileColourFor("black", ["black", "#14141E"])).toBe("black");
    expect(profileColourFor("black", ["red", "#14141E"])).toBe("#14141E");
    expect(profileColourFor("black", ["#FFFFFF"])).toBeNull();
    // Another palette colour never stands in, however close.
    expect(profileColourFor("orange", ["red"])).toBeNull();
    expect(profileColourFor(null, ["#14141E"])).toBeNull();
  });
});

describe("resolveSlice with custom colours", () => {
  const filaments: SliceProfile[] = [
    {
      name: "My PLA",
      base: "Bambu PLA Basic @BBL",
      overrides: { nozzle_temperature: ["215"] },
      colours: [
        { colourId: "#14141E", overrides: { nozzle_temperature: ["230"] } },
        { colourId: "#F0F0F0", overrides: { nozzle_temperature: ["205"] } },
        { colourId: "white", overrides: { nozzle_temperature: ["210"] } },
      ],
    },
  ];
  const base = { processes: [], filaments, plateOverrides: {}, processName: "0.20mm Standard @BBL", filamentName: "My PLA" };

  it("uses the nearest custom colour for a plate colour the profile lacks", () => {
    expect(resolveSlice({ ...base, colourId: "black" }).filamentOverrides).toEqual([{ nozzle_temperature: ["230"] }]);
  });
  it("prefers the exact palette colour over a nearer custom one", () => {
    expect(resolveSlice({ ...base, colourId: "white" }).filamentOverrides).toEqual([{ nozzle_temperature: ["210"] }]);
  });
  it("uses the profile's own values when no custom colour is within reach", () => {
    expect(resolveSlice({ ...base, colourId: "red" }).filamentOverrides).toEqual([{ nozzle_temperature: ["215"] }]);
  });
  it("counts a near custom colour on the tray as the plate's colour", () => {
    expect(traySlicedWarning({ profileName: "My PLA", colourId: "#14141E" }, { filamentPreset: "My PLA", colourId: "black", colourName: "Black" })).toBeNull();
    expect(traySlicedWarning({ profileName: "My PLA", colourId: "#F0F0F0" }, { filamentPreset: "My PLA", colourId: "black", colourName: "Black" })).toMatch(/#F0F0F0.*Black/);
  });
});

describe("names", () => {
  it("numbers a clash", () => {
    expect(uniqueName("PLA", ["PETG"])).toBe("PLA");
    expect(uniqueName("PLA", ["PLA"])).toBe("PLA (1)");
    expect(uniqueName("PLA", ["PLA", "PLA (1)"])).toBe("PLA (2)");
  });
  it("names copies", () => {
    expect(copyName("PLA", ["PLA"])).toBe("PLA (copy)");
    expect(copyName("PLA", ["PLA", "PLA (copy)"])).toBe("PLA (copy 2)");
  });
});

describe("traySlicedWarning", () => {
  const plate = { filamentPreset: "My PLA", colourId: "red", colourName: "Red" };
  it("is quiet when the tray agrees", () => {
    expect(traySlicedWarning({ profileName: "My PLA", colourId: "red" }, plate)).toBeNull();
    expect(traySlicedWarning({ profileName: "My PLA", colourId: null }, plate)).toBeNull();
  });
  it("says when the profile or the colour differs", () => {
    expect(traySlicedWarning({ profileName: "Other", colourId: "black" }, plate)).toMatch(/Other in Black.*My PLA in Red/);
    expect(traySlicedWarning({ profileName: "My PLA", colourId: "blue" }, plate)).toMatch(/Blue.*Red/);
  });
});
