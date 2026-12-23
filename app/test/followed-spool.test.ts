import { describe, expect, it } from "vitest";

import { followedSpool, settingsColourId } from "@shared/profile-colours";

const t = (extruder: number | null, profileName: string | null, colourId: string | null, label: string) => ({ extruder, profileName, colourId, label });

describe("following the loaded spool on several nozzles or toolheads", () => {
  const u1 = [t(0, "PLA A", "red", "Toolhead 1"), t(1, "PLA A", "blue", "Toolhead 2"), t(2, null, null, "Toolhead 3")];
  it("takes the spool on the toolhead picked", () => {
    expect(followedSpool(u1, 1, "PLA A", "red")?.label).toBe("Toolhead 2");
    expect(followedSpool(u1, 0, "PLA A", "blue")?.label).toBe("Toolhead 1");
  });
  it("a toolhead's only spool counts even when it matched no profile", () => {
    expect(followedSpool(u1, 2, "PLA A", "red")?.label).toBe("Toolhead 3");
  });
  it("with no toolhead picked, any spool of the profile", () => {
    expect(followedSpool(u1, null, "PLA A", "blue")?.label).toBe("Toolhead 2");
  });
  it("an H2 nozzle's AMS: only its trays, the profile's nearest colour", () => {
    const h2 = [t(0, "PLA A", "red", "AMS 1 · 1"), t(1, "PLA A", "blue", "AMS 2 · 1"), t(1, "PLA A", "white", "AMS 2 · 2")];
    expect(followedSpool(h2, 1, "PLA A", "red")?.label).toBe("AMS 2 · 1");
    expect(followedSpool(h2, 1, "PLA A", "white")?.label).toBe("AMS 2 · 2");
    expect(settingsColourId(null, h2, "PLA A", "red", 1)).toBe("blue");
  });
});
