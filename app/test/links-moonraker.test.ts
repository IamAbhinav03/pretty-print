import { describe, expect, it } from "vitest";

import { moonrakerState } from "../src/server/links/moonraker";

const idle = { print_stats: { state: "standby", filename: "" }, webhooks: { state: "ready" }, heater_bed: { temperature: 24, target: 0 }, extruder: { temperature: 25, target: 0 }, toolhead: { extruder: "extruder", homed_axes: "xyz" } };

describe("moonrakerState", () => {
  it("maps standby to IDLE", () => {
    const s = moonrakerState(idle);
    expect(s.gcodeState).toBe("IDLE");
    expect(s.percent).toBeNull();
    expect(s.homed).toEqual({ x: true, y: true, z: true });
    expect(s.commandsAllowed).toBe(true);
    expect(s.toolheads).toBeUndefined();
  });

  it("maps printing at 37% with layers and a clean file name", () => {
    const s = moonrakerState({
      ...idle,
      print_stats: { state: "printing", filename: "plates/P-AB12CD.gcode", print_duration: 740, info: { current_layer: 12, total_layer: 80 } },
      display_status: { progress: 0.37 },
      extruder: { temperature: 210.4, target: 210 },
    });
    expect(s.gcodeState).toBe("RUNNING");
    expect(s.percent).toBe(37);
    expect(s.layer).toBe(12);
    expect(s.totalLayers).toBe(80);
    expect(s.subtask).toBe("P-AB12CD");
    expect(s.remainingMinutes).toBe(Math.round((740 / 0.37 - 740) / 60));
    expect(s.nozzleTemp).toBe(210.4);
    expect(s.nozzleTarget).toBe(210);
  });

  it("falls back to the sd card progress and gives no estimate under 1%", () => {
    const s = moonrakerState({ ...idle, print_stats: { state: "printing", print_duration: 10 }, virtual_sdcard: { progress: 0.005 } });
    expect(s.percent).toBe(1);
    expect(s.remainingMinutes).toBeNull();
  });

  it("maps paused, complete and cancelled", () => {
    expect(moonrakerState({ ...idle, print_stats: { state: "paused" } }).gcodeState).toBe("PAUSE");
    expect(moonrakerState({ ...idle, print_stats: { state: "complete" } }).gcodeState).toBe("FINISH");
    expect(moonrakerState({ ...idle, print_stats: { state: "cancelled" } }).gcodeState).toBe("FAILED");
  });

  it("maps a firmware shutdown to FAILED with a message, and startup to PREPARE", () => {
    const s = moonrakerState({ ...idle, webhooks: { state: "shutdown", state_message: "Lost communication with MCU" } });
    expect(s.gcodeState).toBe("FAILED");
    expect(s.error).toBe("Lost communication with MCU");
    expect(moonrakerState({ ...idle, webhooks: { state: "startup" } }).gcodeState).toBe("PREPARE");
  });

  it("reports every toolhead and the active nozzle on a multi-extruder printer", () => {
    const s = moonrakerState({
      ...idle,
      toolhead: { extruder: "extruder1", homed_axes: "xy" },
      extruder: { temperature: 30, target: 0 },
      extruder1: { temperature: 220, target: 225 },
      extruder2: { temperature: 28, target: 0 },
      "filament_detect": { channels: [{}, { filament_type: "PLA", color: "ff6a13", vendor: "Snapmaker" }] },
    });
    expect(s.nozzleTemp).toBe(220);
    expect(s.nozzleTarget).toBe(225);
    expect(s.activeNozzle).toBe(1);
    expect(s.nozzles).toHaveLength(3);
    expect(s.homed).toEqual({ x: true, y: true, z: false });
    expect(s.toolheads?.map((t) => t.active)).toEqual([false, true, false]);
    expect(s.toolheads?.[1]).toMatchObject({ index: 1, temp: 220, target: 225, filament: { type: "PLA", colour: "#FF6A13", name: "Snapmaker" } });
    expect(s.toolheads?.[0]?.filament).toBeNull();
  });
});
