import type { PrinterState } from "./printer-state";

/*
 * What can be done to a printer from the Printers page, and when. The page
 * greys a button out with the reason; the server refuses with the same words.
 * They work on whatever the printer is running, a print started from Bambu
 * Studio or its own screen included, not only our plates.
 */

export const PRINTER_ACTIONS = ["home", "pause", "resume", "stop"] as const;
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
};

export const DEVELOPER_MODE_OFF =
  "Developer Mode is off, so the printer only lets itself be watched. On the printer, open Settings, then Network, and turn on LAN Only Mode, then Developer Mode.";

/** Why `action` can't be done right now, in words fit to show, or null when it can. */
export function controlProblem(action: PrinterAction, printer: { configured: boolean; live: PrinterState | null }): string | null {
  const { live } = printer;
  if (!printer.configured) return "Set the printer up first.";
  if (!live || live.connection !== "online") return "The printer is not connected right now.";
  if (live.commandsAllowed === false) return DEVELOPER_MODE_OFF;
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
