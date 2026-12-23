import { describe, expect, it } from "vitest";

import { nozzleSizesOf, nozzleWarning, readRemembered, remember, settle, startChoices, type Choices, type Printer } from "../src/client/pages/plate-builder/choices";
import { cleanNozzles, machineFor, misfits, reportsNozzleOf, senseNozzle, sizesOf } from "../src/shared/nozzle-sizes";
import { DEFAULT_SETTINGS } from "../src/shared/print-settings";
import type { PrinterState } from "../src/shared/printer-state";

const state = (over: Partial<PrinterState>): PrinterState =>
  ({ connection: "online", error: null, lastReportAt: 1, gcodeState: "IDLE", trays: [], trayNow: null, ...over }) as PrinterState;

describe("does a printer say its nozzle", () => {
  it("Bambus do", () => expect(senseNozzle("bambu", state({ connection: "offline" }))).toBe(true));
  it("waits for a full report", () => expect(senseNozzle("moonraker", state({ lastReportAt: null }))).toBeNull());
  it("a toolchanger whose toolheads carry a size does", () => {
    const toolheads = [{ index: 0, temp: 20, target: 0, active: true, nozzle: 0.4 }];
    expect(senseNozzle("moonraker", state({ toolheads } as Partial<PrinterState>))).toBe(true);
  });
  it("plain Klipper and PrusaLink do not", () => {
    expect(senseNozzle("moonraker", state({}))).toBe(false);
    expect(senseNozzle("prusalink", state({}))).toBe(false);
  });
  it("the saved answer wins; before it only Bambus", () => {
    expect(reportsNozzleOf({ link: "moonraker", reportsNozzle: true })).toBe(true);
    expect(reportsNozzleOf({ link: "moonraker", reportsNozzle: null })).toBe(false);
    expect(reportsNozzleOf({ link: "bambu", reportsNozzle: null })).toBe(true);
  });
});

describe("which sizes may be saved", () => {
  const offered = ["0.2", "0.4", "0.6", "0.8"];
  it("sorts and drops repeats", () => expect(cleanNozzles(["0.6", "0.4", "0.40"], offered)).toEqual(["0.4", "0.6"]));
  it("needs at least one", () => expect(() => cleanNozzles([], offered)).toThrow(/at least one/));
  it("only sizes the model has a profile for", () => expect(() => cleanNozzles(["0.4", "1.0"], offered)).toThrow(/no profile for a 1 mm/));
  it("always lists the printer's own size", () => {
    expect(sizesOf({ nozzle: "0.4", nozzles: ["0.6"] })).toEqual(["0.4", "0.6"]);
    expect(sizesOf({ nozzle: "0.4" })).toEqual(["0.4"]);
  });
});

describe("which machine preset a plate is sliced with", () => {
  const printer = { nozzle: "0.4", machinePreset: "M 0.4", defaultProcess: "P 0.4" };
  const cat = [
    { nozzle: "0.4", machine: "M 0.4", defaultProcess: "P 0.4" },
    { nozzle: "0.6", machine: "M 0.6", defaultProcess: "P 0.6" },
  ];
  it("the printer's own when the plate has no nozzle or the same one", () => {
    expect(machineFor(printer, null, cat)).toEqual({ machine: "M 0.4", defaultProcess: "P 0.4", other: false });
    expect(machineFor(printer, "0.40", cat)?.other).toBe(false);
  });
  it("the catalogue's for another size", () => expect(machineFor(printer, "0.6", cat)).toEqual({ machine: "M 0.6", defaultProcess: "P 0.6", other: true }));
  it("nothing for a size the model lacks", () => expect(machineFor(printer, "0.8", cat)).toBeNull());
  it("names the profiles whose base does not fit", () => expect(misfits([{ name: "Mine", base: "A" }, { name: "Yours", base: "B" }], ["B"])).toEqual(["Mine"]));
});

const printer = (over: Partial<Printer> = {}): Printer =>
  ({
    id: "x", code: "M-X", name: "X", engine: "orca", maintenance: false, canSend: true, nozzle: "0.4",
    bed: { width: 256, depth: 256, height: 256, origin: [0, 0], excludeAreas: [], keepClearAreas: [] },
    bedType: "Textured PEI Plate", processes: ["Std"], defaultProcess: "Std", processSettings: {}, filaments: [], reportsFilament: false, trays: [],
    nozzleSizes: [
      { nozzle: "0.4", badProcesses: [], badFilaments: [] },
      { nozzle: "0.6", badProcesses: ["Std"], badFilaments: ["PLA mine"] },
    ],
    ...over,
  }) as Printer;

const choices = (over: Partial<Choices> = {}): Choices => ({ printerCode: "M-X", processPreset: "Std", filamentPreset: "PLA mine", extruder: null, nozzle: null, bedType: "Textured PEI Plate", settings: DEFAULT_SETTINGS, notes: "", ...over });

describe("the nozzle choice in the builder", () => {
  it("is offered only with several sizes", () => {
    expect(nozzleSizesOf(printer())).toEqual(["0.4", "0.6"]);
    expect(nozzleSizesOf(printer({ nozzleSizes: [] }))).toEqual([]);
  });
  it("is dropped when the printer has no such size, or it is the printer's own", () => {
    expect(settle(choices({ nozzle: "0.8" }), printer(), "PLA").nozzle).toBeNull();
    expect(settle(choices({ nozzle: "0.4" }), printer(), "PLA").nozzle).toBeNull();
    expect(settle(choices({ nozzle: "0.6" }), printer(), "PLA").nozzle).toBe("0.6");
    expect(settle(choices({ nozzle: "0.6" }), printer({ nozzleSizes: [] }), "PLA").nozzle).toBeNull();
  });
  it("warns when a profile is for the other size, never when it is the printer's own", () => {
    expect(nozzleWarning(printer(), choices({ nozzle: "0.6" }))).toMatch(/quality and filament profiles are for a 0.4 mm nozzle/);
    expect(nozzleWarning(printer(), choices({ nozzle: "0.6", processPreset: "Fine" }))).toMatch(/filament profile is for a 0.4 mm/);
    expect(nozzleWarning(printer(), choices())).toBeNull();
  });
  it("is remembered per printer and comes back", () => {
    const saved = remember(null, choices({ nozzle: "0.6" }), "PLA");
    const read = readRemembered(JSON.parse(JSON.stringify(saved)));
    expect(read?.nozzles).toEqual({ "M-X": "0.6" });
    expect(startChoices([printer()], "PLA", [], read).nozzle).toBe("0.6");
    expect(remember(read, choices({ nozzle: null }), "PLA").nozzles).toEqual({ "M-X": "" });
  });
});
