/* Which colour settings a plate slices with: the spool it really prints from. */
import { describe, expect, it } from "vitest";

import { NO_COLOUR_SETTINGS, loadedSpool, settingsColourId } from "@shared/profile-colours";

const trays = [
  { label: "A1", profileName: "Bambu PLA Basic", colourId: "black" },
  { label: "A2", profileName: "Bambu PETG HF", colourId: "green" },
];

describe("colour settings follow the loaded spool", () => {
  it("uses the loaded spool's colour, not the colour the model asked for", () => {
    expect(settingsColourId(null, trays, "Bambu PLA Basic", "green")).toBe("black");
  });

  it("prefers a spool in the plate's own colour when one is loaded", () => {
    const two = [...trays, { label: "A3", profileName: "Bambu PLA Basic", colourId: "green" }];
    expect(loadedSpool(two, "Bambu PLA Basic", "green")?.label).toBe("A3");
  });

  it("falls back to the plate's colour when none of that profile is loaded", () => {
    expect(settingsColourId(null, trays, "Generic PLA", "green")).toBe("green");
  });

  it("keeps a colour picked by hand, or none at all", () => {
    expect(settingsColourId("white", trays, "Bambu PLA Basic", "green")).toBe("white");
    expect(settingsColourId(NO_COLOUR_SETTINGS, trays, "Bambu PLA Basic", "green")).toBeNull();
  });
});
