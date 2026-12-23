/** The plate builder's print settings: profile names, moving between printers, Custom, and what was used last. */
import { describe, expect, it } from "vitest";

import {
  isCustom,
  nearestProcess,
  onPrinter,
  profilesOf,
  qualityOf,
  readRemembered,
  remember,
  settle,
  settleNozzle,
  startChoices,
  withProfile,
  type Choices,
  type Printer,
} from "@client/pages/plate-builder/choices";
import type { PrinterView } from "@shared/api";
import { DEFAULT_SETTINGS } from "@shared/print-settings";
import type { PrinterState } from "@shared/printer-state";

const bambuProcesses = ["0.08mm High Quality", "0.12mm High Quality", "0.16mm High Quality", "0.16mm Standard", "0.20mm High Quality", "0.20mm Standard", "0.24mm Standard"].map((p) => `${p} @BBL P2S`);
const orcaProcesses = ["0.08 Extra Fine", "0.08 High Quality", "0.12 Fine", "0.16 High Quality", "0.16 Optimal", "0.20 Quality", "0.20 Standard", "0.20 Strength", "0.24 Draft", "0.28 Extra Draft"].map((p) => `${p} @Snapmaker U1 (0.4 nozzle)`);

const printer = (over: Partial<Printer>): Printer =>
  ({
    id: "x",
    code: "M-X",
    name: "X",
    engine: "bambu",
    maintenance: false,
    canSend: true,
    bed: { width: 256, depth: 256, height: 256, origin: [0, 0], excludeAreas: [], keepClearAreas: [] },
    bedType: "Textured PEI Plate",
    processes: [],
    defaultProcess: "",
    processSettings: {},
    filaments: [],
    ...over,
  }) as Printer;

const p2s = printer({
  code: "M-P2S",
  name: "P2S",
  processes: bambuProcesses,
  defaultProcess: "0.20mm Standard @BBL P2S",
  processSettings: Object.fromEntries(bambuProcesses.map((p) => [p, { ...DEFAULT_SETTINGS, wallLoops: /High Quality/.test(p) ? 3 : 2 }])),
  filaments: [
    { name: "Bambu PLA Matte @BBL P2S", type: "PLA", mine: false },
    { name: "Bambu PLA Basic @BBL P2S", type: "PLA", mine: false },
    { name: "Generic PLA @BBL P2S", type: "PLA", mine: false },
    { name: "Bambu PETG Basic @BBL P2S", type: "PETG", mine: false },
  ],
});
const u1 = printer({
  code: "M-U1",
  name: "U1 test",
  engine: "orca",
  bedType: "",
  bed: { ...p2s.bed, width: 270, depth: 270, height: 270 },
  processes: orcaProcesses,
  defaultProcess: "0.20 Standard @Snapmaker U1 (0.4 nozzle)",
  processSettings: Object.fromEntries(orcaProcesses.map((p) => [p, { ...DEFAULT_SETTINGS, topShells: 4 }])),
  filaments: [
    { name: "Bambu PLA Basic @System", type: "PLA", mine: false },
    { name: "Generic PLA @System", type: "PLA", mine: false },
    { name: "Snapmaker PLA Basic @U1", type: "PLA", mine: false },
    { name: "Bambu PLA Matte @System", type: "PLA", mine: false },
  ],
});

describe("quality names", () => {
  it("read Bambu names", () => {
    expect(qualityOf("0.20mm Standard @BBL P2S")).toEqual({ label: "Normal", hint: "0.20 mm layers" });
    expect(qualityOf("0.08mm High Quality @BBL P2S").label).toBe("Finest, neater");
    expect(qualityOf("0.20mm Voron Part Settings @BBL H2C").label).toBe("Normal, Voron Part");
  });
  it("read Orca names, which have no mm", () => {
    expect(qualityOf("0.16 Optimal @Snapmaker U1 (0.4 nozzle)")).toEqual({ label: "Fine", hint: "0.16 mm layers" });
    expect(qualityOf("0.08 Extra Fine @Snapmaker U1 (0.4 nozzle)").label).toBe("Finest");
    expect(qualityOf("0.20 Quality @Snapmaker U1 (0.4 nozzle)").label).toBe("Normal, neater");
    expect(qualityOf("0.28 Extra Draft @Snapmaker U1 (0.4 nozzle)").label).toBe("0.28 mm");
  });
  it("fall back to the name without its printer", () => {
    expect(qualityOf("My own @BBL P2S")).toEqual({ label: "My own", hint: "" });
  });
});

describe("moving a quality between printers", () => {
  it("Bambu to Orca: same height, then same kind", () => {
    expect(nearestProcess("0.20mm Standard @BBL P2S", u1)).toBe("0.20 Standard @Snapmaker U1 (0.4 nozzle)");
    expect(nearestProcess("0.20mm High Quality @BBL P2S", u1)).toBe("0.20 Quality @Snapmaker U1 (0.4 nozzle)");
    expect(nearestProcess("0.16mm Standard @BBL P2S", u1)).toBe("0.16 Optimal @Snapmaker U1 (0.4 nozzle)");
    expect(nearestProcess("0.12mm High Quality @BBL P2S", u1)).toBe("0.12 Fine @Snapmaker U1 (0.4 nozzle)");
  });
  it("Orca to Bambu", () => {
    expect(nearestProcess("0.16 Optimal @Snapmaker U1 (0.4 nozzle)", p2s)).toBe("0.16mm Standard @BBL P2S");
    expect(nearestProcess("0.08 Extra Fine @Snapmaker U1 (0.4 nozzle)", p2s)).toBe("0.08mm High Quality @BBL P2S");
    expect(nearestProcess("0.24 Draft @Snapmaker U1 (0.4 nozzle)", p2s)).toBe("0.24mm Standard @BBL P2S");
    expect(nearestProcess("0.20 Strength @Snapmaker U1 (0.4 nozzle)", p2s)).toBe("0.20mm Standard @BBL P2S");
  });
  it("a height the printer lacks falls back to its default", () => {
    expect(nearestProcess("0.28 Extra Draft @Snapmaker U1 (0.4 nozzle)", p2s)).toBe(p2s.defaultProcess);
  });
});

describe("filament profiles", () => {
  it("rank the printer maker's own basic profile first", () => {
    expect(profilesOf(u1, "PLA")[0]!.name).toBe("Snapmaker PLA Basic @U1");
    expect(profilesOf(p2s, "PLA")[0]!.name).toBe("Bambu PLA Basic @BBL P2S");
  });
});

const fresh = (): Choices => startChoices([p2s], "PLA", []);

describe("Custom", () => {
  it("starts from the profile's own settings, on Textured PEI when the printer names no sheet", () => {
    const c = startChoices([u1], "PLA", []);
    expect(c.settings.topShells).toBe(4);
    expect(c.bedType).toBe("Textured PEI Plate");
    expect(isCustom(c, u1)).toBe(false);
  });
  it("shows once a setting is changed, and a profile resets it", () => {
    const changed = { ...fresh(), settings: { ...fresh().settings, infillDensity: 40 } };
    expect(isCustom(changed, p2s)).toBe(true);
    const reset = withProfile(changed, p2s, "0.20mm High Quality @BBL P2S");
    expect(reset.settings).toEqual({ ...DEFAULT_SETTINGS, wallLoops: 3 });
    expect(isCustom(reset, p2s)).toBe(false);
  });
  it("changes made by hand move with the printer; untouched settings become the new profile's", () => {
    const untouched = onPrinter(fresh(), p2s, u1, "PLA");
    expect(untouched.settings.topShells).toBe(4);
    expect(isCustom(untouched, u1)).toBe(false);
    expect(untouched.bedType).toBe("Textured PEI Plate");
    expect(untouched.filamentPreset).toBe("Snapmaker PLA Basic @U1");

    const changed = { ...fresh(), settings: { ...fresh().settings, infillDensity: 40 } };
    const moved = onPrinter(changed, p2s, u1, "PLA");
    expect(moved.settings.infillDensity).toBe(40);
    expect(isCustom(moved, u1)).toBe(true);
  });
  it("a filament picked on purpose comes along when the other printer has it", () => {
    const matte = { ...fresh(), filamentPreset: "Bambu PLA Matte @BBL P2S" };
    expect(onPrinter(matte, p2s, u1, "PLA").filamentPreset).toBe("Bambu PLA Matte @System");
  });
});

describe("settling", () => {
  it("never leaves a select blank", () => {
    const odd: Choices = { ...fresh(), printerCode: u1.code, processPreset: "0.20mm Standard @BBL P2S", filamentPreset: "", bedType: "" };
    const s = settle(odd, u1, "PLA");
    expect(s.processPreset).toBe("0.20 Standard @Snapmaker U1 (0.4 nozzle)");
    expect(s.filamentPreset).toBe("Snapmaker PLA Basic @U1");
    expect(s.bedType).toBe("Textured PEI Plate");
  });
  it("returns the same object when nothing needs fixing", () => {
    const c = fresh();
    expect(settle(c, p2s, "PLA")).toBe(c);
  });
});

describe("what was used last", () => {
  const custom: Choices = {
    printerCode: u1.code,
    processPreset: "0.12 Fine @Snapmaker U1 (0.4 nozzle)",
    filamentPreset: "Generic PLA @System",
    extruder: null, nozzle: null,
    bedType: "Cool Plate",
    settings: { ...DEFAULT_SETTINGS, topShells: 4, infillDensity: 35 },
    notes: "",
  };
  const last = remember(null, custom, "PLA");

  it("comes back as it was, Custom included", () => {
    const c = startChoices([p2s, u1], "PLA", [], last);
    expect(c).toEqual(custom);
    expect(isCustom(c, u1)).toBe(true);
  });
  it("survives a trip through storage, and rubbish is dropped", () => {
    expect(readRemembered(JSON.parse(JSON.stringify(last)))).toEqual(last);
    expect(readRemembered({ v: 2 })).toBeNull();
    expect(readRemembered("nope")).toBeNull();
    expect(readRemembered({ ...last, settings: { infillDensity: 900 } })!.settings).toEqual(DEFAULT_SETTINGS);
  });
  it("moves to another printer when theirs is under maintenance, keeping the changes", () => {
    const c = startChoices([p2s, { ...u1, maintenance: true }], "PLA", [], last);
    expect(c.printerCode).toBe(p2s.code);
    expect(c.processPreset).toBe("0.12mm High Quality @BBL P2S");
    expect(c.settings.infillDensity).toBe(35);
    expect(c.bedType).toBe("Cool Plate");
    expect(c.filamentPreset).toBe("Generic PLA @BBL P2S");
  });
  it("moves when the plate does not fit their printer", () => {
    const tall = [{ size: { x: 10, y: 10, z: 230 }, copies: 1 }];
    const small = { ...u1, bed: { ...u1.bed, height: 200 } };
    expect(startChoices([p2s, small], "PLA", tall, last).printerCode).toBe(p2s.code);
  });
  it("falls back field by field when a printer is gone or a profile is stale", () => {
    const stale = { ...last, printerCode: "M-GONE", processPreset: "0.16mm Standard @BBL GONE", bedType: "Glass" };
    const c = startChoices([p2s], "PLA", [], stale);
    expect(c.printerCode).toBe(p2s.code);
    expect(c.processPreset).toBe("0.16mm Standard @BBL P2S");
    expect(c.bedType).toBe("Textured PEI Plate");
    expect(c.filamentPreset).toBe("Bambu PLA Basic @BBL P2S");
    expect(c.settings.infillDensity).toBe(35);
  });
  it("recalls the filament per printer and material", () => {
    const both = remember(remember(null, { ...custom, printerCode: p2s.code, processPreset: p2s.defaultProcess, filamentPreset: "Bambu PETG Basic @BBL P2S" }, "PETG"), custom, "PLA");
    expect(startChoices([p2s], "PETG", [], both).filamentPreset).toBe("Bambu PETG Basic @BBL P2S");
    expect(startChoices([u1], "PLA", [], both).filamentPreset).toBe("Generic PLA @System");
  });
});

describe("Prusa names", () => {
  it("read in the same words, and map to the plain one", () => {
    expect(qualityOf("0.20mm SPEED @CORE One 0.4")).toEqual({ label: "Normal", hint: "0.20 mm layers" });
    expect(qualityOf("0.15mm STRUCTURAL @CORE One 0.4").label).toBe("0.15 mm, Structural");
    expect(nearestProcess("0.20mm SPEED @CORE One 0.4", u1)).toBe("0.20 Standard @Snapmaker U1 (0.4 nozzle)");
  });
});

describe("the nozzle or toolhead", () => {
  const state = (over: Partial<PrinterState>): PrinterState => ({ connection: "online", error: null, lastReportAt: 1, gcodeState: "IDLE", percent: null, remainingMinutes: null, layer: null, totalLayers: null, subtask: null, printError: null, nozzleTemp: null, bedTemp: null, trays: [], trayNow: null, commandsAllowed: true, ...over });
  const head = (index: number, type: string | null, colour: string | null, nozzle = 0.4, active = false) => ({ index, temp: 20, target: 0, active, filament: type ? { type, colour, name: null } : null, loaded: Boolean(type), nozzle });
  const view = (live: PrinterState | null, over: Partial<PrinterView> = {}) =>
    ({ code: u1.code, name: "U1 test", link: "moonraker", nozzle: "0.4", look: { base: "snapmaker", extruders: 1, ams: false, spools: 4 }, live, ...over }) as unknown as PrinterView;
  const onU1: Choices = { ...startChoices([u1], "PLA", []), extruder: null };
  const heads = state({ toolheads: [head(0, "PETG", "#000000", 0.4, true), head(1, "PLA", "#ff0000"), head(2, "PLA", "#0000ff"), head(3, null, null)] });

  it("picks the toolhead holding the plate's filament, nearest colour first", () => {
    expect(settleNozzle(onU1, view(heads), "PLA", "#0010ee", true).extruder).toBe(2);
    expect(settleNozzle(onU1, view(heads), "PLA", "#ee1000", true).extruder).toBe(1);
  });
  it("skips a toolhead with the wrong nozzle size", () => {
    const big = state({ toolheads: [head(0, "PLA", "#ff0000", 0.6), head(1, "PLA", "#00ff00")] });
    expect(settleNozzle(onU1, view(big), "PLA", "#ff0000", true).extruder).toBe(1);
  });
  it("falls back on the one in use, then the first", () => {
    expect(settleNozzle(onU1, view(heads), "TPU", "#ffffff", true).extruder).toBe(0);
    expect(settleNozzle(onU1, view(null), "PLA", "#ffffff", true).extruder).toBe(0);
  });
  it("keeps a valid choice, and leaves an old plate's empty one alone", () => {
    expect(settleNozzle({ ...onU1, extruder: 3 }, view(heads), "PLA", "#ff0000", true).extruder).toBe(3);
    expect(settleNozzle(onU1, view(heads), "PLA", "#ff0000", false).extruder).toBeNull();
    expect(settleNozzle({ ...onU1, extruder: 7 }, view(heads), "PLA", "#ff0000", false).extruder).toBe(1);
  });
  it("is none on a one-nozzle printer, and waits for the right printer", () => {
    const single = view(null, { look: { base: "prusa", extruders: 1, ams: false, spools: 1 } as PrinterView["look"], link: "prusalink" as PrinterView["link"] });
    expect(settleNozzle({ ...onU1, extruder: 2 }, single, "PLA", "#ff0000", true).extruder).toBeNull();
    const c = { ...onU1, extruder: 9 };
    expect(settleNozzle(c, view(heads, { code: "M-OTHER" }), "PLA", "#ff0000", true)).toBe(c);
  });
  it("moving printer clears it; the remembered one comes back per printer", () => {
    expect(onPrinter({ ...fresh(), extruder: 1 }, p2s, u1, "PLA").extruder).toBeNull();
    const last = remember(null, { ...onU1, extruder: 2 }, "PLA");
    expect(startChoices([u1], "PLA", [], last).extruder).toBe(2);
    expect(startChoices([p2s], "PLA", [], last).extruder).toBeNull();
  });
});

describe("printers that cannot say what is loaded", () => {
  const blind = { ...u1, reportsFilament: false } as Printer;
  it("start on the first profile, or the one used last on that printer", () => {
    expect(startChoices([blind], "PLA", []).filamentPreset).toBe("Snapmaker PLA Basic @U1");
    const last = remember(null, { ...startChoices([u1], "PLA", []), filamentPreset: "Generic PLA @System" }, "PLA");
    expect(startChoices([blind], "PLA", [], last).filamentPreset).toBe("Generic PLA @System");
  });
  it("settling fills an empty one with the first and keeps a pick", () => {
    const c = { ...startChoices([blind], "PLA", []), filamentPreset: "" };
    expect(settle(c, blind, "PLA").filamentPreset).toBe("Snapmaker PLA Basic @U1");
    const picked = { ...c, filamentPreset: "Generic PLA @System" };
    expect(settle(picked, blind, "PLA")).toBe(picked);
  });
  it("moving onto one picks its first profile; moving off one keeps a pick the other printer has", () => {
    expect(onPrinter(fresh(), p2s, blind, "PLA").filamentPreset).toBe("Snapmaker PLA Basic @U1");
    const picked = { ...startChoices([blind], "PLA", []), filamentPreset: "Bambu PLA Matte @System" };
    expect(onPrinter(picked, blind, p2s, "PLA").filamentPreset).toBe("Bambu PLA Matte @BBL P2S");
  });
});

describe("what is loaded picks the filament profile", () => {
  const loaded = { ...p2s, reportsFilament: true, trays: [{ tray: 0, label: "AMS 1 · 1", type: "PLA", profileName: "Generic PLA @BBL P2S", colourId: "red" }] } as Printer;
  it("a tray of the tab's material and colour wins over the best", () => {
    expect(startChoices([loaded], "PLA", [], null, "red").filamentPreset).toBe("Generic PLA @BBL P2S");
    expect(startChoices([loaded], "PLA", [], null, "blue").filamentPreset).toBe("Bambu PLA Basic @BBL P2S");
  });
  it("and over what was used last", () => {
    const last = remember(null, { ...fresh(), filamentPreset: "Bambu PLA Matte @BBL P2S" }, "PLA");
    expect(startChoices([loaded], "PLA", [], last, "red").filamentPreset).toBe("Generic PLA @BBL P2S");
  });
  it("moving onto the printer picks it too", () => {
    expect(onPrinter(startChoices([u1], "PLA", []), u1, loaded, "PLA", "red").filamentPreset).toBe("Generic PLA @BBL P2S");
  });
});
