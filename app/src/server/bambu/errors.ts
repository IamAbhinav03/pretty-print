import type { PrinterAlert } from "@shared/printer-state";

import table from "./errors-en.json";

/*
 * Bambu printers report trouble as numbers: print_error (one code, the
 * reason a print paused or stopped: AI spaghetti detection, filament run
 * out…) and hms (a list of health messages). Their words come from Bambu's
 * own list (e.bambulab.com/query.php?lang=en), kept in errors-en.json.
 */

const hms = table.hms as Record<string, string>;
const errors = table.errors as Record<string, string>;

/** Codes that are no trouble: the print was cancelled on purpose. */
const NOT_TROUBLE = new Set(["0300400C", "0500400E"]);

const hex = (n: number, width: number) => (n >>> 0).toString(16).toUpperCase().padStart(width, "0");
const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** The words for a print_error code, e.g. 0x03008003; null for 0 and cancels. */
export function printErrorAlert(code: number | null): PrinterAlert | null {
  if (!code) return null;
  const key = hex(code, 8);
  if (NOT_TROUBLE.has(key)) return null;
  return { code: key, words: errors[key] ?? `The printer reported error ${key.slice(0, 4)}-${key.slice(4)}. Look at its screen.`, level: "error" };
}

/** One HMS entry ({ attr, code }) as an alert; null for the info level, which is no trouble. */
export function hmsAlert(entry: unknown): PrinterAlert | null {
  if (typeof entry !== "object" || entry === null) return null;
  const attr = num((entry as Record<string, unknown>).attr);
  const code = num((entry as Record<string, unknown>).code);
  if (attr === null || code === null) return null;
  // The code's top half is how bad it is: 1 fatal, 2 serious, 3 common, 4 info.
  const severity = code >>> 16;
  if (severity >= 4) return null;
  const key = hex(attr, 8) + hex(code, 8);
  const shown = key.match(/.{4}/g)!.join("_");
  return {
    code: shown,
    words: hms[key] ?? `The printer reported health message ${shown}. Look at its screen.`,
    level: severity <= 2 ? "error" : "warning",
  };
}

/** States in which print_error is about the print at hand; when idle, it is left over from an earlier one. */
const ERROR_STATES = new Set(["PREPARE", "RUNNING", "PAUSE", "FAILED", "SLICING"]);

/** Every alert in a Bambu report, the print error first, each message once. */
export function bambuAlerts(report: Record<string, unknown>): PrinterAlert[] {
  const current = typeof report.gcode_state === "string" && ERROR_STATES.has(report.gcode_state);
  const all = [current ? printErrorAlert(num(report.print_error)) : null, ...(Array.isArray(report.hms) ? report.hms.map(hmsAlert) : [])];
  const seen = new Set<string>();
  return all.filter((a): a is PrinterAlert => a !== null && !seen.has(a.words) && (seen.add(a.words), true));
}
