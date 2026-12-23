import { describe, expect, it } from "vitest";

import type { PrinterState } from "@shared/printer-state";

process.env.DATABASE_URL ??= "postgres://unused@localhost/unused";
const { decide, filamentsFromState, pickPlate } = await import("../src/server/history/runs");
type OpenRun = import("../src/server/history/runs").OpenRun;
const { parseMoonrakerMetadata, gramsFromHistory, parsePrusaJob, parseSliceInfo } = await import("../src/server/history/details");

const state = (over: Partial<PrinterState> = {}): PrinterState => ({
  connection: "online",
  error: null,
  lastReportAt: 1,
  gcodeState: "RUNNING",
  percent: 10,
  remainingMinutes: 50,
  layer: 3,
  totalLayers: 30,
  subtask: "benchy",
  printError: null,
  nozzleTemp: 200,
  bedTemp: 60,
  trays: [],
  trayNow: null,
  commandsAllowed: true,
  ...over,
});
const run = (over: Partial<OpenRun> = {}): OpenRun => ({ id: "r1", subtask: "benchy", status: "printing", percent: 10, layer: 3, totalLayers: 30, remainingMinutes: 50, ...over });

describe("the run state machine", () => {
  it("opens a run when a print starts, and not without a job name", () => {
    expect(decide(null, state({ gcodeState: "PREPARE" }))).toMatchObject([{ kind: "open", subtask: "benchy" }]);
    expect(decide(null, state({ subtask: null }))).toEqual([]);
    expect(decide(null, state({ gcodeState: "IDLE" }))).toEqual([]);
    expect(decide(null, state({ gcodeState: "FINISH" }))).toEqual([]);
  });
  it("updates progress, and notes pause and resume as status changes", () => {
    expect(decide(run(), state({ percent: 20 }))).toMatchObject([{ kind: "update", statusChanged: false, progress: { percent: 20 } }]);
    expect(decide(run(), state({ gcodeState: "PAUSE" }))).toMatchObject([{ kind: "update", statusChanged: true, progress: { status: "paused" } }]);
    expect(decide(run({ status: "paused" }), state())).toMatchObject([{ kind: "update", statusChanged: true, progress: { status: "printing" } }]);
    expect(decide(run(), state({ percent: 10 }))).toEqual([]);
  });
  it("closes as printed on FINISH", () => {
    expect(decide(run({ percent: 98 }), state({ gcodeState: "FINISH" }))).toMatchObject([{ kind: "close", status: "printed", progress: { percent: 100 } }]);
  });
  it("tells failed from cancelled", () => {
    expect(decide(run(), state({ gcodeState: "FAILED", printError: 0x0300400c }))).toMatchObject([{ kind: "close", status: "cancelled", error: null }]);
    expect(decide(run(), state({ gcodeState: "FAILED", printError: 0x07008011 }))).toMatchObject([{ kind: "close", status: "failed", error: expect.stringContaining("07008011") }]);
    expect(decide(run(), state({ gcodeState: "FAILED" }))).toMatchObject([{ kind: "close", status: "cancelled" }]);
    expect(decide(run(), state({ gcodeState: "FAILED", error: "The printer firmware has shut down." }))).toMatchObject([{ kind: "close", status: "failed" }]);
  });
  it("does not close on an offline blip", () => {
    expect(decide(run(), state({ connection: "offline" }))).toEqual([]);
    expect(decide(run(), state({ connection: "connecting", gcodeState: null }))).toEqual([]);
    expect(decide(run(), state({ connection: "error", gcodeState: "IDLE" }))).toEqual([]);
  });
  it("closes a run the printer went idle on: cancelled, or printed if it was nearly done", () => {
    expect(decide(run({ percent: 40 }), state({ gcodeState: "IDLE", subtask: null }))).toMatchObject([{ kind: "close", status: "cancelled" }]);
    expect(decide(run({ percent: 99 }), state({ gcodeState: "IDLE", subtask: null }))).toMatchObject([{ kind: "close", status: "printed", progress: { percent: 100 } }]);
  });
  it("closes the old run and opens the new one when the job changes", () => {
    expect(decide(run({ percent: 50 }), state({ subtask: "other", percent: 1 }))).toMatchObject([
      { kind: "close", status: "cancelled" },
      { kind: "open", subtask: "other" },
    ]);
    expect(decide(run({ percent: 100 }), state({ subtask: "other", gcodeState: "FINISH" }))).toMatchObject([{ kind: "close", status: "printed" }]);
  });
  it("picks a run up after a restart without opening a duplicate", () => {
    // The recorder rebuilds the open run from the database; the same job's next report just updates it.
    expect(decide(run({ percent: 30 }), state({ percent: 35 }))).toMatchObject([{ kind: "update" }]);
    expect(decide(run({ percent: 30 }), state({ percent: null, layer: null, totalLayers: null, remainingMinutes: null }))).toEqual([]);
  });
});

describe("what a print uses", () => {
  const tray = (index: number, type: string | null, colour: string | null) => ({ index, unit: 0, slot: index, extruder: 0, type, colour, infoIdx: null, remain: null, name: null });
  it("takes the Bambu tray in use, or every loaded tray", () => {
    const trays = [tray(0, "PLA", "#FF0000"), tray(1, "PETG", "#00FF00"), tray(2, null, null)];
    expect(filamentsFromState("bambu", state({ trays, trayNow: 1 }))).toEqual([{ type: "PETG", colourHex: "#00ff00", grams: null }]);
    expect(filamentsFromState("bambu", state({ trays, trayNow: null }))).toHaveLength(2);
  });
  it("takes Klipper toolheads that hold filament, the active one first", () => {
    const heads = [
      { index: 0, temp: 1, target: 0, active: false, filament: { type: "PLA", colour: "#111111", name: null } },
      { index: 1, temp: 1, target: 0, active: true, filament: { type: "ABS", colour: null, name: null } },
      { index: 2, temp: 1, target: 0, active: false, filament: null },
    ];
    expect(filamentsFromState("moonraker", state({ toolheads: heads }))).toEqual([{ type: "ABS", colourHex: null, grams: null }]);
    expect(filamentsFromState("moonraker", state({ toolheads: heads.map((h) => ({ ...h, active: false })) }))).toHaveLength(2);
    expect(filamentsFromState("prusalink", state())).toEqual([]);
  });
});

describe("matching a run to a plate", () => {
  it("takes the most recently sent plate with that task name", () => {
    const plates = [
      { taskName: "P-AAAAA", sentAt: new Date("2026-01-01") },
      { taskName: "P-AAAAA", sentAt: new Date("2026-02-01") },
      { taskName: "P-BBBBB", sentAt: new Date("2026-03-01") },
    ];
    expect(pickPlate(plates, "P-AAAAA")).toBe(plates[1]);
    expect(pickPlate(plates, "benchy")).toBeNull();
  });
});

describe("what the printers' files say", () => {
  it("reads Moonraker metadata and turns filament length into grams", () => {
    const meta = { result: { filament_type: "PLA", filament_colors: ["#FF6A13"], filament_weight_total: 20, filament_total: 6000, estimated_time: 900 } };
    expect(parseMoonrakerMetadata(meta)).toMatchObject({ filaments: [{ type: "PLA", colourHex: "#ff6a13", grams: 20 }], gramsEstimated: 20 });
    const history = { result: { jobs: [{ filename: "x.gcode", filament_used: 3000 }, { filename: "b.gcode", filament_used: 10 }] } };
    expect(gramsFromHistory(history, "x.gcode", { weightTotal: 20, lengthTotal: 6000 })).toEqual({ grams: 10, usedMm: 3000 });
    expect(gramsFromHistory(history, "x.gcode", { weightTotal: null, lengthTotal: null })).toEqual({ grams: null, usedMm: 3000 });
    expect(parseMoonrakerMetadata({})).toBeNull();
  });
  it("reads PrusaLink's job and Bambu's slice_info", () => {
    expect(parsePrusaJob({ file: { display_name: "a.gcode", meta: { filament_type: "PETG", "filament used [g]": 12.5 } } })).toMatchObject({ file: "a.gcode", filaments: [{ type: "PETG", grams: 12.5 }], gramsEstimated: 12.5 });
    const xml = `<config><plate><filament id="1" type="PLA" color="#FFFFFF" used_m="1.2" used_g="3.5" /><filament id="2" type="PETG" color="#000000" used_g="1.5"/></plate></config>`;
    expect(parseSliceInfo(xml)).toMatchObject({ gramsEstimated: 5, filaments: [{ type: "PLA", colourHex: "#ffffff", grams: 3.5 }, { type: "PETG" }] });
    expect(parseSliceInfo("<config/>")).toBeNull();
  });
});
