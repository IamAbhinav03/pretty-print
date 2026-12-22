import { describe, expect, it } from "vitest";

import { DEV_MODE_HELP } from "@server/bambu/ack";
import type { Ack, PrinterLink } from "@server/bambu/link";
import type { ToolheadSupport } from "@server/bambu/readings";
import { ToolheadBody, extrudeMessage, goHome, homeMessage, isCoreXY, jogMessage, moveToolhead, nozzleTempMessage } from "@server/bambu/toolhead";
import { DEVELOPER_MODE_OFF, NOZZLE_TEMP_RANGE, nozzleTempProblem, toolheadBlocked, toolheadProblem, type ToolheadInput } from "@shared/printer-controls";
import type { PrinterState } from "@shared/printer-state";

const GCODE: ToolheadSupport = { mqttHoming: false, mqttAxis: false, newProtocol: false, extruders: 1 };
const MQTT: ToolheadSupport = { mqttHoming: true, mqttAxis: true, newProtocol: true, extruders: 2 };

/** Bambu Studio's axis move (DevAxisCtrl.cpp Ctrl_Axis) for one value and feed rate. */
const move = (axis: string, value: string, feed: number) => `M211 S \nM211 X1 Y1 Z1\nM1002 push_ref_mode\nG91 \nG1 ${axis}${value} F${feed}\nM1002 pop_ref_mode\nM211 R\n`;

describe("the commands, exactly as Bambu Studio sends them", () => {
  it("homes with G28, or back_to_center when the printer offers it", () => {
    expect(homeMessage(GCODE)).toEqual({ command: "gcode_line", fields: { param: "G28 \n" } });
    expect(homeMessage(MQTT)).toEqual({ command: "back_to_center", fields: {} });
  });

  it("jogs X and Y at F3000 and the bed at F900, wrapped in soft end stops and a relative move", () => {
    expect(jogMessage("x", 10, 1, GCODE)).toEqual({ command: "gcode_line", fields: { param: move("X", "10.0", 3000) } });
    expect(jogMessage("x", 1, -1, GCODE).fields.param).toBe(move("X", "-1.0", 3000));
    expect(jogMessage("y", 1, 1, GCODE).fields.param).toBe(move("Y", "1.0", 3000));
    expect(jogMessage("y", 10, -1, GCODE).fields.param).toBe(move("Y", "-10.0", 3000));
    // Bed up is minus Z (Bambu Studio's z_up_10 is Z -10).
    expect(jogMessage("z", 10, -1, GCODE).fields.param).toBe(move("Z", "-10.0", 900));
    expect(jogMessage("z", 1, 1, GCODE).fields.param).toBe(move("Z", "1.0", 900));
  });

  it("writes out the whole G-code for one move, character for character", () => {
    expect(jogMessage("x", 10, 1, GCODE).fields.param).toBe("M211 S \nM211 X1 Y1 Z1\nM1002 push_ref_mode\nG91 \nG1 X10.0 F3000\nM1002 pop_ref_mode\nM211 R\n");
  });

  it("uses xyz_ctrl when the printer offers it: mode 1 for 10 mm, 0 for 1 mm", () => {
    expect(jogMessage("x", 10, 1, MQTT)).toEqual({ command: "xyz_ctrl", fields: { axis: "X", dir: 1, mode: 1 } });
    expect(jogMessage("z", 1, -1, MQTT)).toEqual({ command: "xyz_ctrl", fields: { axis: "Z", dir: -1, mode: 0 } });
  });

  it("flips Y and Z on a bed slinger, as Bambu Studio does, but not on CoreXY printers", () => {
    expect(isCoreXY("H2C")).toBe(true);
    expect(isCoreXY("P2S")).toBe(true);
    expect(isCoreXY("A1 mini")).toBe(false);
    expect(jogMessage("y", 1, 1, GCODE, false).fields.param).toBe(move("Y", "-1.0", 3000));
    expect(jogMessage("x", 1, 1, GCODE, false).fields.param).toBe(move("X", "1.0", 3000));
    expect(jogMessage("z", 10, -1, MQTT, false).fields).toEqual({ axis: "Z", dir: 1, mode: 1 });
  });

  it("extrudes and retracts 10 mm: M83 and G0 E at F900, or set_extrusion_length on the new protocol", () => {
    expect(extrudeMessage(1, GCODE, 0)).toEqual({ command: "gcode_line", fields: { param: "M83 \nG0 E10.0 F900\n" } });
    expect(extrudeMessage(-1, GCODE, 0).fields.param).toBe("M83 \nG0 E-10.0 F900\n");
    expect(extrudeMessage(-1, MQTT, 1)).toEqual({ command: "set_extrusion_length", fields: { extruder_index: 1, length: -10 } });
  });

  it("sets the nozzle with M104, or set_nozzle_temp for one nozzle of two", () => {
    expect(nozzleTempMessage(220, GCODE, 0)).toEqual({ command: "gcode_line", fields: { param: "M104 S220\n" } });
    expect(nozzleTempMessage(0, GCODE, 0).fields.param).toBe("M104 S0\n");
    expect(nozzleTempMessage(250, MQTT, 1)).toEqual({ command: "set_nozzle_temp", fields: { extruder_index: 1, target_temp: 250 } });
  });
});

describe("ToolheadBody: only the known choices get through", () => {
  const ok = (v: unknown) => ToolheadBody.safeParse(v).success;

  it("takes the few real choices", () => {
    expect(ok({ kind: "jog", axis: "x", step: 1, dir: 1 })).toBe(true);
    expect(ok({ kind: "jog", axis: "z", step: 10, dir: -1 })).toBe(true);
    expect(ok({ kind: "extrude", dir: -1 })).toBe(true);
    expect(ok({ kind: "nozzle", temp: 220 })).toBe(true);
    expect(ok({ kind: "nozzle", temp: 0 })).toBe(true);
  });

  it("refuses raw G-code, other axes, steps, directions and extra fields", () => {
    expect(ok({ kind: "gcode", param: "G28\n" })).toBe(false);
    expect(ok({ kind: "jog", axis: "x", step: 1, dir: 1, param: "M104 S300\n" })).toBe(false);
    expect(ok({ kind: "jog", axis: "e", step: 1, dir: 1 })).toBe(false);
    expect(ok({ kind: "jog", axis: "X", step: 1, dir: 1 })).toBe(false);
    expect(ok({ kind: "jog", axis: "x", step: 0.1, dir: 1 })).toBe(false);
    expect(ok({ kind: "jog", axis: "x", step: 100, dir: 1 })).toBe(false);
    expect(ok({ kind: "jog", axis: "x", step: "10", dir: 1 })).toBe(false);
    expect(ok({ kind: "jog", axis: "x", step: 1, dir: 2 })).toBe(false);
    expect(ok({ kind: "jog", axis: "x", step: 1, dir: 0 })).toBe(false);
    expect(ok({ kind: "extrude", dir: 1, length: 500 })).toBe(false);
    expect(ok({ kind: "extrude" })).toBe(false);
    expect(ok(null)).toBe(false);
  });

  it("refuses nozzle temperatures outside 20 to 300 (0 aside) and fractions", () => {
    expect(ok({ kind: "nozzle", temp: 301 })).toBe(false);
    expect(ok({ kind: "nozzle", temp: 10 })).toBe(false);
    expect(ok({ kind: "nozzle", temp: -5 })).toBe(false);
    expect(ok({ kind: "nozzle", temp: 220.5 })).toBe(false);
    expect(ok({ kind: "nozzle", temp: "220" })).toBe(false);
    const refused = ToolheadBody.safeParse({ kind: "nozzle", temp: 400 });
    expect(refused.success ? null : refused.error.issues[0]?.message).toBe(NOZZLE_TEMP_RANGE);
  });
});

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
    nozzleTemp: 25,
    bedTemp: 24,
    trays: [],
    trayNow: null,
    commandsAllowed: true,
    ...patch,
  };
}

const JOG_X: ToolheadInput = { kind: "jog", axis: "x", step: 1, dir: 1 };
const JOG_Z: ToolheadInput = { kind: "jog", axis: "z", step: 10, dir: -1 };
const EXTRUDE: ToolheadInput = { kind: "extrude", dir: 1 };

describe("toolheadProblem", () => {
  const ready = { configured: true, live: live("IDLE") };

  it("allows the toolhead only while idle, set up, connected and in Developer Mode", () => {
    for (const state of ["IDLE", "FINISH", "FAILED", null]) expect(toolheadProblem(JOG_X, { configured: true, live: live(state) })).toBeNull();
    expect(toolheadProblem(JOG_X, { configured: true, live: live("RUNNING") })).toBe("Not while it is printing.");
    expect(toolheadProblem(JOG_X, { configured: true, live: live("PREPARE") })).toBe("Not while it is printing.");
    expect(toolheadProblem(JOG_X, { configured: true, live: live("PAUSE") })).toBe("Not in the middle of a print, even a paused one.");
    expect(toolheadProblem(JOG_X, { configured: true, live: live("SLICING") })).toBe("Not while it is busy.");
    expect(toolheadProblem(JOG_X, { configured: false, live: live("IDLE") })).toBe("Set the printer up first.");
    expect(toolheadProblem(JOG_X, { configured: true, live: null })).toBe("The printer is not connected right now.");
    expect(toolheadProblem(JOG_X, { configured: true, live: live("IDLE", { connection: "offline" }) })).toBe("The printer is not connected right now.");
    expect(toolheadProblem(JOG_X, { configured: true, live: live("IDLE", { commandsAllowed: false }) })).toBe(DEVELOPER_MODE_OFF);
    expect(toolheadBlocked(ready)).toBeNull();
  });

  it("asks for homing before X or Y move, as Bambu Studio does, but lets the bed move", () => {
    const unhomed = { configured: true, live: live("IDLE", { homed: { x: false, y: true, z: false } }) };
    expect(toolheadProblem(JOG_X, unhomed)).toMatch(/^Home it first/);
    expect(toolheadProblem({ kind: "jog", axis: "y", step: 1, dir: 1 }, unhomed)).toBeNull();
    expect(toolheadProblem(JOG_Z, unhomed)).toBeNull();
    // Not said: allowed, as Bambu Studio treats a missing flag.
    expect(toolheadProblem(JOG_X, { configured: true, live: live("IDLE", { homed: null }) })).toBeNull();
  });

  it("only extrudes through a nozzle at 170 °C or more", () => {
    expect(toolheadProblem(EXTRUDE, ready)).toBe("Heat the nozzle to 170 °C or more first. It is at 25 °C.");
    expect(toolheadProblem(EXTRUDE, { configured: true, live: live("IDLE", { nozzleTemp: 169.4 }) })).toMatch(/It is at 169 °C/);
    expect(toolheadProblem(EXTRUDE, { configured: true, live: live("IDLE", { nozzleTemp: 170 }) })).toBeNull();
    expect(toolheadProblem({ kind: "extrude", dir: -1 }, { configured: true, live: live("IDLE", { nozzleTemp: 215 }) })).toBeNull();
    expect(toolheadProblem(EXTRUDE, { configured: true, live: live("IDLE", { nozzleTemp: null }) })).toBe("It has not said how hot the nozzle is yet.");
  });

  it("waits while a two-nozzle printer is changing nozzles", () => {
    const nozzles = [
      { id: 0, temp: 220, target: 220 },
      { id: 1, temp: 30, target: 0 },
    ];
    const switching = { configured: true, live: live("IDLE", { nozzles, activeNozzle: null, nozzleTemp: 220 }) };
    expect(toolheadProblem(EXTRUDE, switching)).toMatch(/changing nozzles/);
    expect(toolheadProblem({ kind: "nozzle", temp: 200 }, switching)).toMatch(/changing nozzles/);
    expect(toolheadProblem(EXTRUDE, { configured: true, live: live("IDLE", { nozzles, activeNozzle: 0, nozzleTemp: 220 }) })).toBeNull();
  });

  it("takes nozzle temperatures of 20 to 300 °C, or 0 for off", () => {
    expect(nozzleTempProblem(0)).toBeNull();
    expect(nozzleTempProblem(20)).toBeNull();
    expect(nozzleTempProblem(300)).toBeNull();
    expect(nozzleTempProblem(19)).toBe(NOZZLE_TEMP_RANGE);
    expect(nozzleTempProblem(301)).toBe(NOZZLE_TEMP_RANGE);
    expect(nozzleTempProblem(200.5)).toBe(NOZZLE_TEMP_RANGE);
    expect(toolheadProblem({ kind: "nozzle", temp: 500 }, ready)).toBe(NOZZLE_TEMP_RANGE);
  });
});

describe("sending to the printer", () => {
  const fakeLink = (support: ToolheadSupport | undefined, state: Partial<PrinterState> = {}, ack: Ack | null = { result: "success" }) => {
    const sent: Array<{ command: string; fields: Record<string, unknown> }> = [];
    const link = {
      state: { commandsAllowed: true, activeNozzle: null, ...state },
      support,
      command: async (command: string, fields: Record<string, unknown> = {}) => {
        sent.push({ command, fields });
        return ack;
      },
    } as unknown as PrinterLink;
    return { link, sent };
  };

  it("acts on the nozzle in use on a two-nozzle printer", async () => {
    const { link, sent } = fakeLink(MQTT, { activeNozzle: 1 });
    await moveToolhead(link, EXTRUDE, "H2C");
    await moveToolhead(link, { kind: "nozzle", temp: 230 }, "H2C");
    expect(sent).toEqual([
      { command: "set_extrusion_length", fields: { extruder_index: 1, length: 10 } },
      { command: "set_nozzle_temp", fields: { extruder_index: 1, target_temp: 230 } },
    ]);
  });

  it("uses the G-code forms when the printer has not offered the others", async () => {
    const { link, sent } = fakeLink(GCODE);
    await moveToolhead(link, JOG_Z, "P2S");
    await goHome(link);
    expect(sent).toEqual([
      { command: "gcode_line", fields: { param: move("Z", "-10.0", 900) } },
      { command: "gcode_line", fields: { param: "G28 \n" } },
    ]);
  });

  it("homes with back_to_center when the printer offers it", async () => {
    const { link, sent } = fakeLink(MQTT);
    await goHome(link);
    expect(sent).toEqual([{ command: "back_to_center", fields: {} }]);
  });

  it("says why when the printer says no, and refuses without Developer Mode", async () => {
    await expect(moveToolhead(fakeLink(GCODE, {}, { result: "failed", reason: "busy", errCode: 7 }).link, JOG_X, "P2S")).rejects.toThrow("The printer would not move: busy (7).");
    await expect(moveToolhead(fakeLink(GCODE, {}, { result: "failed", reason: "cold" }).link, { kind: "extrude", dir: -1 }, "P2S")).rejects.toThrow(/would not retract/);
    await expect(moveToolhead(fakeLink(GCODE, { commandsAllowed: false }).link, JOG_X, "P2S")).rejects.toThrow(DEV_MODE_HELP);
    await expect(moveToolhead(fakeLink(GCODE, {}, null).link, JOG_X, "P2S")).resolves.toBeUndefined();
  });
});
