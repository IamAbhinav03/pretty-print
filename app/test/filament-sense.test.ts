import { describe, expect, it } from "vitest";

import { reportsFilamentOf, senseFilament } from "../src/server/filament-sense-rules";
import type { PrinterState } from "@shared/printer-state";

const state = (over: Partial<PrinterState>): PrinterState =>
  ({ connection: "online", error: null, lastReportAt: 1, gcodeState: "IDLE", percent: null, remainingMinutes: null, layer: null, totalLayers: null, subtask: null, printError: null, nozzleTemp: null, bedTemp: null, trays: [], trayNow: null, commandsAllowed: null, ...over }) as PrinterState;

describe("does a printer say what is loaded", () => {
  it("Bambus always do", () => expect(senseFilament("bambu", state({ connection: "offline" }))).toBe(true));
  it("waits for a full report", () => {
    expect(senseFilament("moonraker", state({ connection: "connecting" }))).toBeNull();
    expect(senseFilament("moonraker", state({ lastReportAt: null }))).toBeNull();
  });
  it("a U1 with filament set on its toolheads does", () => {
    const toolheads = [{ index: 0, temp: 20, target: 0, active: true, filament: { type: "PLA", colour: "#FF0000", name: null } }];
    expect(senseFilament("moonraker", state({ toolheads }))).toBe(true);
  });
  it("a plain Klipper printer does not", () => expect(senseFilament("moonraker", state({}))).toBe(false));
  it("the saved answer wins; before it, only Bambus", () => {
    expect(reportsFilamentOf({ link: "moonraker", reportsFilament: true })).toBe(true);
    expect(reportsFilamentOf({ link: "moonraker", reportsFilament: null })).toBe(false);
    expect(reportsFilamentOf({ link: "bambu", reportsFilament: null })).toBe(true);
  });
});
