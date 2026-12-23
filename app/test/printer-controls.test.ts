import { describe, expect, it } from "vitest";

import { DEVELOPER_MODE_OFF, controlProblem, controlsShown, type PrinterAction } from "@shared/printer-controls";
import type { PrinterState } from "@shared/printer-state";

function live(gcodeState: string | null, patch: Partial<PrinterState> = {}): PrinterState {
  return {
    connection: "online",
    error: null,
    lastReportAt: 0,
    gcodeState,
    percent: null,
    remainingMinutes: null,
    layer: null,
    totalLayers: null,
    subtask: null,
    printError: null,
    nozzleTemp: null,
    bedTemp: null,
    trays: [],
    trayNow: null,
    commandsAllowed: true,
    ...patch,
  };
}

const allowed = (state: string | null) =>
  (["home", "pause", "resume", "stop"] as PrinterAction[]).filter((a) => controlProblem(a, { configured: true, live: live(state) }) === null);

describe("controlProblem", () => {
  it("allows each control only in its states", () => {
    expect(allowed("IDLE")).toEqual(["home"]);
    expect(allowed("FINISH")).toEqual(["home"]);
    expect(allowed("FAILED")).toEqual(["home"]);
    expect(allowed(null)).toEqual(["home"]);
    expect(allowed("RUNNING")).toEqual(["pause", "stop"]);
    expect(allowed("PREPARE")).toEqual(["pause", "stop"]);
    expect(allowed("PAUSE")).toEqual(["resume", "stop"]);
    expect(allowed("SLICING")).toEqual([]);
  });

  it("says why, in words", () => {
    expect(controlProblem("home", { configured: true, live: live("RUNNING") })).toMatch(/while it is printing/);
    expect(controlProblem("pause", { configured: true, live: live("PAUSE") })).toBe("It is already paused.");
    expect(controlProblem("resume", { configured: true, live: live("RUNNING") })).toBe("It is not paused.");
    expect(controlProblem("stop", { configured: true, live: live("IDLE") })).toBe("Nothing is printing.");
  });

  it("refuses everything when the printer can't be told", () => {
    for (const action of ["home", "pause", "resume", "stop"] as PrinterAction[]) {
      expect(controlProblem(action, { configured: false, live: null })).toBe("Set the printer up first.");
      expect(controlProblem(action, { configured: true, live: null })).toMatch(/not connected/);
      expect(controlProblem(action, { configured: true, live: live("RUNNING", { connection: "offline" }) })).toMatch(/not connected/);
      expect(controlProblem(action, { configured: true, live: live("PAUSE", { commandsAllowed: false }) })).toBe(DEVELOPER_MODE_OFF);
    }
  });

  it("does not hold back while it is not yet known whether Developer Mode is on", () => {
    expect(controlProblem("pause", { configured: true, live: live("RUNNING", { commandsAllowed: null }) })).toBeNull();
  });
});

describe("controlsShown", () => {
  it("swaps Pause and Resume, and shows Home only when idle", () => {
    expect(controlsShown(live("RUNNING"))).toEqual(["pause", "stop"]);
    expect(controlsShown(live("PREPARE"))).toEqual(["pause", "stop"]);
    expect(controlsShown(live("PAUSE"))).toEqual(["resume", "stop"]);
    expect(controlsShown(live("IDLE"))).toEqual(["home"]);
    expect(controlsShown(live("FINISH"))).toEqual(["home"]);
    expect(controlsShown(live("SLICING"))).toEqual([]);
    expect(controlsShown(live("RUNNING", { connection: "offline" }))).toEqual([]);
    expect(controlsShown(null)).toEqual([]);
  });

  it("still shows the buttons, greyed out, when Developer Mode is off", () => {
    const state = live("RUNNING", { commandsAllowed: false });
    expect(controlsShown(state)).toEqual(["pause", "stop"]);
    expect(controlProblem("pause", { configured: true, live: state })).toBe(DEVELOPER_MODE_OFF);
  });
});

describe("emergency stop", () => {
  it("is allowed in every state while online, and refused when offline or not set up", () => {
    for (const state of ["IDLE", "RUNNING", "PAUSE", "PREPARE", "FAILED", "SLICING", null]) {
      expect(controlProblem("estop", { configured: true, live: live(state) })).toBeNull();
    }
    expect(controlProblem("estop", { configured: true, live: live("RUNNING", { connection: "offline" }) })).not.toBeNull();
    expect(controlProblem("estop", { configured: false, live: live("RUNNING") })).not.toBeNull();
    expect(controlProblem("estop", { configured: true, live: live("RUNNING", { commandsAllowed: false }) })).toBe(DEVELOPER_MODE_OFF);
  });

  it("offers a firmware restart only once the firmware is down", () => {
    expect(controlProblem("restart", { configured: true, live: live("FAILED", { firmwareDown: true }) })).toBeNull();
    expect(controlProblem("restart", { configured: true, live: live("IDLE") })).not.toBeNull();
  });

  it("never shows up among the print controls", () => {
    for (const state of ["IDLE", "RUNNING", "PAUSE"]) expect(controlsShown(live(state))).not.toContain("estop");
  });
});
