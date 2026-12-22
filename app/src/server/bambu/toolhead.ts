import { z } from "zod";

import { EXTRUDE_MM, JOG_AXES, TEMP_CEILING, heaterRange, heaterTempProblem, type Direction, type Heater, type JogAxis, type JogStep, type ToolheadInput } from "@shared/printer-controls";

import { DEV_MODE_HELP, ackError, ackSucceeded } from "./ack";
import type { PrinterLink } from "./link";
import type { ToolheadSupport } from "./readings";

/*
 * The printer commands behind the toolhead pad, exactly as Bambu Studio
 * sends them. Each has an MQTT form for firmware that offers it and a
 * G-code form for the rest; which one is decided from the printer's own
 * report (see readings.ts), as Bambu Studio decides it.
 *
 * Sources (bambulab/BambuStudio, src/slic3r/GUI):
 *   DeviceCore/DevAxisCtrl.cpp   Ctrl_GoHome, Ctrl_Axis
 *   DeviceWeb/ViewModels/DevicePage/ControlPanel/ViewModelActions.cpp
 *                                run_axis (steps and feed rates), run_extrude
 *                                (10 mm, 170 °C), set_extruder_temp,
 *                                set_bed_temp
 *   DeviceManager.cpp            publish_gcode, command_extruder_control,
 *                                command_set_nozzle, command_set_nozzle_new,
 *                                command_set_bed
 */

/**
 * What the page may ask for: these few choices and nothing else (unknown
 * keys are refused too). The commands themselves are written here, so no
 * G-code ever comes from the page.
 */
const Dir = z.union([z.literal(1), z.literal(-1)], { error: "A direction is 1 or -1." });
/** A whole number of degrees, 0 (off) or 20 up to the most any printer we know takes. Each printer's own limit is checked after. */
const temperature = (heater: Heater) => z.number().int(heaterRange(TEMP_CEILING[heater])).refine((t) => heaterTempProblem(t, TEMP_CEILING[heater]) === null, heaterRange(TEMP_CEILING[heater]));
export const ToolheadBody = z.discriminatedUnion(
  "kind",
  [
    z.strictObject({ kind: z.literal("jog"), axis: z.enum(JOG_AXES), step: z.union([z.literal(1), z.literal(10)], { error: "A step is 1 or 10 mm." }), dir: Dir }),
    z.strictObject({ kind: z.literal("extrude"), dir: Dir }),
    z.strictObject({ kind: z.literal("nozzle"), temp: temperature("nozzle") }),
    z.strictObject({ kind: z.literal("bed"), temp: temperature("bed") }),
  ],
  { error: "Jog, extrude, nozzle or bed only." },
) satisfies z.ZodType<ToolheadInput, unknown>;

export type PrinterMessage = { command: string; fields: Record<string, unknown> };

/** What publish_gcode sends: { print: { command: "gcode_line", param } }. */
const gcodeLine = (param: string): PrinterMessage => ({ command: "gcode_line", fields: { param } });

/** run_axis: X and Y at 3000 mm/min, the bed at 900. */
const FEED: Record<JogAxis, number> = { x: 3000, y: 3000, z: 900 };
/** run_extrude: 900 mm/min. */
const EXTRUDE_FEED = 900;

/** Bed slingers (A1, A1 mini) flip Y and Z in Bambu Studio; the H2 and P series are CoreXY. */
export const isCoreXY = (model: string) => !/^\s*A1/i.test(model);

/** Ctrl_GoHome, when not printing. */
export function homeMessage(support: Pick<ToolheadSupport, "mqttHoming">): PrinterMessage {
  return support.mqttHoming ? { command: "back_to_center", fields: {} } : gcodeLine("G28 \n");
}

/**
 * Ctrl_Axis for X, Y or Z. The G-code turns soft end stops on for the move
 * (M211), moves relative to where it is (G91 between push_ref_mode and
 * pop_ref_mode), then puts things back.
 */
export function jogMessage(axis: JogAxis, step: JogStep, dir: Direction, support: Pick<ToolheadSupport, "mqttAxis">, coreXY = true): PrinterMessage {
  const letter = axis.toUpperCase();
  const sign = !coreXY && axis !== "x" ? -dir : dir;
  if (support.mqttAxis) return { command: "xyz_ctrl", fields: { axis: letter, dir: sign, mode: step >= 10 ? 1 : 0 } };
  const value = (sign * step).toFixed(1);
  return gcodeLine(`M211 S \nM211 X1 Y1 Z1\nM1002 push_ref_mode\nG91 \nG1 ${letter}${value} F${FEED[axis]}\nM1002 pop_ref_mode\nM211 R\n`);
}

/** run_extrude: 10 mm out (+1) or back (−1) through the nozzle in use. */
export function extrudeMessage(dir: Direction, support: Pick<ToolheadSupport, "newProtocol">, nozzle: number): PrinterMessage {
  const length = dir * EXTRUDE_MM;
  if (support.newProtocol) return { command: "set_extrusion_length", fields: { extruder_index: nozzle, length } };
  return gcodeLine(`M83 \nG0 E${length.toFixed(1)} F${EXTRUDE_FEED}\n`);
}

/** set_extruder_temp: one command per nozzle on a two-nozzle printer, M104 on the rest. */
export function nozzleTempMessage(temp: number, support: Pick<ToolheadSupport, "extruders">, nozzle: number): PrinterMessage {
  if (support.extruders >= 2) return { command: "set_nozzle_temp", fields: { extruder_index: nozzle, target_temp: temp } };
  return gcodeLine(`M104 S${temp}\n`);
}

/** command_set_bed: "set_bed_temp" on firmware that offers it, M140 on the rest. */
export function bedTempMessage(temp: number, support: Pick<ToolheadSupport, "mqttBed">): PrinterMessage {
  if (support.mqttBed) return { command: "set_bed_temp", fields: { temp } };
  return gcodeLine(`M140 S${temp}\n`);
}

export function toolheadMessage(input: ToolheadInput, support: ToolheadSupport, { coreXY, nozzle }: { coreXY: boolean; nozzle: number }): PrinterMessage {
  switch (input.kind) {
    case "jog":
      return jogMessage(input.axis, input.step, input.dir, support, coreXY);
    case "extrude":
      return extrudeMessage(input.dir, support, nozzle);
    case "nozzle":
      return nozzleTempMessage(input.temp, support, nozzle);
    case "bed":
      return bedTempMessage(input.temp, support);
  }
}

/** How long to wait for the printer's reply. Bambu Studio does not wait at all; silence counts as done. */
const REPLY_MS = 3_000;

/** No `support` on a stand-in link (tests): the G-code forms. */
const supportOf = (link: PrinterLink): ToolheadSupport => link.support ?? { mqttHoming: false, mqttAxis: false, mqttBed: false, newProtocol: false, extruders: 1 };

async function send(link: PrinterLink, message: PrinterMessage, what: string, timeoutMs = REPLY_MS) {
  if (link.state.commandsAllowed === false) throw new Error(DEV_MODE_HELP);
  const ack = await link.command(message.command, message.fields, timeoutMs);
  if (ack && !ackSucceeded(ack)) throw ackError(ack, what);
}

/** Send the print head home. */
export async function goHome(link: PrinterLink) {
  await send(link, homeMessage(supportOf(link)), "go home", 8_000);
}

/**
 * Jog, extrude, or set the nozzle or bed temperature, acting on the nozzle in use
 * on a two-nozzle printer (Bambu Studio's current extruder). The caller has
 * checked toolheadProblem first.
 */
export async function moveToolhead(link: PrinterLink, input: ToolheadInput, model: string) {
  const message = toolheadMessage(input, supportOf(link), { coreXY: isCoreXY(model), nozzle: link.state.activeNozzle ?? 0 });
  const what = { jog: "move", extrude: input.kind === "extrude" && input.dir < 0 ? "retract" : "extrude", nozzle: "set the nozzle temperature", bed: "set the bed temperature" }[input.kind];
  await send(link, message, what);
}
