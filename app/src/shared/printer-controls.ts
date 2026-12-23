import type { PrinterState } from "./printer-state";

/*
 * What can be done to a printer from the Printers page, and when. The page
 * greys a button out with the reason; the server refuses with the same words.
 * They work on whatever the printer is running, a print started from Bambu
 * Studio or its own screen included, not only our plates.
 */

export const PRINTER_ACTIONS = ["home", "pause", "resume", "stop", "estop", "restart"] as const;
export type PrinterAction = (typeof PRINTER_ACTIONS)[number];
export type PrinterControlInput = { action: PrinterAction };

/** Printing, by the printer's own word (gcode_state). */
export const PRINTING_STATES = ["RUNNING", "PREPARE"] as const;
/** Nothing on the go: free to move. */
export const IDLE_STATES = ["IDLE", "FINISH", "FAILED"] as const;

const WHEN: Record<PrinterAction, readonly string[]> = {
  home: IDLE_STATES,
  pause: PRINTING_STATES,
  resume: ["PAUSE"],
  stop: [...PRINTING_STATES, "PAUSE"],
  // An emergency stop works whatever the printer is doing.
  estop: [],
  restart: [],
};

export const DEVELOPER_MODE_OFF =
  "Developer Mode is off, so the printer only lets itself be watched. On the printer, open Settings, then Network, and turn on LAN Only Mode, then Developer Mode.";

/** Why `action` can't be done right now, in words fit to show, or null when it can. */
export function controlProblem(action: PrinterAction, printer: { configured: boolean; live: PrinterState | null }): string | null {
  const { live } = printer;
  if (!printer.configured) return "Set the printer up first.";
  if (!live || live.connection !== "online") return "The printer is not connected right now.";
  if (live.commandsAllowed === false) return DEVELOPER_MODE_OFF;
  if (action === "estop") return null;
  if (action === "restart") return live.firmwareDown ? null : "The firmware is running.";
  const state = live.gcodeState ?? "IDLE";
  if (WHEN[action].includes(state)) return null;
  switch (action) {
    case "home":
      return state === "PAUSE" ? "It can't go home in the middle of a print, even a paused one." : "It can't go home while it is printing.";
    case "pause":
      return state === "PAUSE" ? "It is already paused." : "Nothing is printing.";
    case "resume":
      return "It is not paused.";
    case "stop":
      return "Nothing is printing.";
  }
}

/** Which controls a printer card shows: Pause or Resume and Cancel while a print is on, Home when idle, none while it is out of reach. */
export function controlsShown(live: PrinterState | null): PrinterAction[] {
  if (!live || live.connection !== "online") return [];
  const state = live.gcodeState ?? "IDLE";
  if (state === "PAUSE") return ["resume", "stop"];
  if ((PRINTING_STATES as readonly string[]).includes(state)) return ["pause", "stop"];
  if ((IDLE_STATES as readonly string[]).includes(state)) return ["home"];
  return [];
}

/*
 * The toolhead, moved by hand as in Bambu Studio's Control panel
 * (DeviceWeb ControlPanel, ViewModelActions.cpp): jog X, Y and the bed (Z)
 * by 1 or 10 mm, push filament out or pull it back 10 mm, and set the
 * nozzle and bed temperatures. Only while nothing is printing. The server
 * builds the printer's commands itself from these few choices; no G-code
 * comes from the page.
 */

export const JOG_AXES = ["x", "y", "z"] as const;
export type JogAxis = (typeof JOG_AXES)[number];
/** Bambu Studio offers 1 and 10 mm, nothing finer. */
export const JOG_STEPS = [1, 10] as const;
export type JogStep = (typeof JOG_STEPS)[number];
/** +1 is the axis's own plus direction: X right, Y back, Z the bed down. Extruding is +1, retracting −1. */
export type Direction = 1 | -1;

/** How far one press of Extrude or Retract moves the filament (Bambu Studio's e_up_10 and e_down_10). */
export const EXTRUDE_MM = 10;
/** Bambu Studio will not move filament through a nozzle cooler than this. */
export const MIN_EXTRUDE_TEMP = 170;

export type Heater = "nozzle" | "bed";

export type ToolheadInput =
  | { kind: "jog"; axis: JogAxis; step: JogStep; dir: Direction }
  | { kind: "extrude"; dir: Direction }
  | { kind: Heater; temp: number };

/** The lowest a heater is set to, 0 (off) aside: Bambu Studio's floor when the printer gives no range. */
export const TEMP_MIN = 20;
/**
 * The most a heater can be set to on any printer we know (the H2 series'
 * nozzles, the bed's BED_TEMP_LIMIT). The server refuses anything above it
 * before it looks at the printer's own limit.
 */
export const TEMP_CEILING: Record<Heater, number> = { nozzle: 350, bed: 120 };
/** Bambu Studio's limits when neither the printer nor its model says: 300 °C (set_extruder_temp), 120 °C (BED_TEMP_LIMIT). */
const DEFAULT_MAX: Record<Heater, number> = { nozzle: 300, bed: 120 };
/** Bambu Studio's printer files (resources/printers): O1C and O1D are the H2C and H2D, N7 the P2S, N6 the X2D. */
const MODEL_MAX: Array<[RegExp, Record<Heater, number>]> = [
  [/^\s*H2/i, { nozzle: 350, bed: 120 }],
  [/^\s*P2S/i, { nozzle: 300, bed: 110 }],
  [/^\s*X2D/i, { nozzle: 300, bed: 120 }],
];

/**
 * The most `heater` can be set to on this printer: the range the printer
 * reports (nozzle_temp_range, bed_temp_range), else its model's, else
 * Bambu Studio's default. Never above TEMP_CEILING.
 */
export function heaterMax(heater: Heater, model = "", live?: PrinterState | null): number {
  const reported = live?.tempRanges?.[heater]?.[1];
  const max = reported && reported > TEMP_MIN ? reported : (MODEL_MAX.find(([re]) => re.test(model))?.[1][heater] ?? DEFAULT_MAX[heater]);
  return Math.min(max, TEMP_CEILING[heater]);
}

export const heaterRange = (max: number) => `Pick ${TEMP_MIN} to ${max} °C, or 0 to turn it off.`;

/** Null for a temperature a heater can be set to, else what to pick. */
export function heaterTempProblem(temp: number, max: number): string | null {
  if (!Number.isInteger(temp)) return heaterRange(max);
  return temp === 0 || (temp >= TEMP_MIN && temp <= max) ? null : heaterRange(max);
}

type ToolheadPrinter = { configured: boolean; live: PrinterState | null; /** For its temperature limits. */ model?: string };

/** Why nothing on the toolhead can be used now, or null when it can (what the whole panel hangs on). */
export function toolheadBlocked(printer: ToolheadPrinter): string | null {
  const { live } = printer;
  if (!printer.configured) return "Set the printer up first.";
  if (!live || live.connection !== "online") return "The printer is not connected right now.";
  if (live.commandsAllowed === false) return DEVELOPER_MODE_OFF;
  const state = live.gcodeState ?? "IDLE";
  if ((IDLE_STATES as readonly string[]).includes(state)) return null;
  if (state === "PAUSE") return "Not in the middle of a print, even a paused one.";
  return (PRINTING_STATES as readonly string[]).includes(state) ? "Not while it is printing." : "Not while it is busy.";
}

/** Why `input` can't be done now, in words fit to show, or null when it can. The page and the server both ask. */
export function toolheadProblem(input: ToolheadInput, printer: ToolheadPrinter): string | null {
  const blocked = toolheadBlocked(printer);
  if (blocked) return blocked;
  const live = printer.live!;
  const twoNozzles = (live.nozzles?.length ?? 0) >= 2;
  switch (input.kind) {
    case "jog": {
      // As Bambu Studio: X and Y wait for homing; the bed (Z) may move either way.
      const homed = live.homed;
      if (input.axis !== "z" && homed && !homed[input.axis]) return "Home it first, so it knows where the toolhead is.";
      return null;
    }
    case "extrude": {
      if (twoNozzles && live.activeNozzle == null) return "It is changing nozzles. Try again in a moment.";
      const temp = live.nozzleTemp;
      if (temp == null) return "It has not said how hot the nozzle is yet.";
      if (temp < MIN_EXTRUDE_TEMP) return `Heat the nozzle to ${MIN_EXTRUDE_TEMP} °C or more first. It is at ${Math.round(temp)} °C.`;
      return null;
    }
    case "nozzle":
      if (twoNozzles && live.activeNozzle == null) return "It is changing nozzles. Try again in a moment.";
      return heaterTempProblem(input.temp, heaterMax("nozzle", printer.model, live));
    case "bed":
      return heaterTempProblem(input.temp, heaterMax("bed", printer.model, live));
  }
}
