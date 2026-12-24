import { printErrorAlert } from "@server/bambu/errors";
import { endedOf } from "@server/printer-jobs";
import type { RunFilament, RunStatus } from "@shared/history";
import type { PrinterState } from "@shared/printer-state";

/*
 * The state machine behind the print history: given the run that is open on
 * a printer (or none) and its newest report, what happens to the history.
 * Pure: the recorder does the reading and writing.
 */

/** States in which a print is under way (the tracker's idea of running, too). */
export const RUNNING_STATES = new Set(["PREPARE", "RUNNING", "PAUSE", "SLICING"]);
/** Closed as printed when the printer lets go this far in. */
const NEARLY_DONE = 99;

/** What the recorder remembers of the open run on a printer. */
export type OpenRun = {
  id: string;
  /** The printer's name for the job (its subtask): how reports find the run. */
  subtask: string;
  status: "printing" | "paused";
  percent: number | null;
  layer: number | null;
  totalLayers: number | null;
  remainingMinutes: number | null;
};

export type RunProgress = Pick<OpenRun, "status" | "percent" | "layer" | "totalLayers" | "remainingMinutes">;

export type RunAction =
  | { kind: "open"; subtask: string; progress: RunProgress }
  | { kind: "update"; progress: RunProgress; statusChanged: boolean }
  | { kind: "close"; status: Exclude<RunStatus, "printing" | "paused">; error: string | null; progress: RunProgress };

const progressOf = (state: PrinterState, status: RunProgress["status"]): RunProgress => ({
  status,
  percent: state.percent,
  layer: state.layer,
  totalLayers: state.totalLayers,
  remainingMinutes: state.remainingMinutes,
});

/** The words the tracker uses on a plate for a print the printer ended with this state. */
export function failureWords(state: Pick<PrinterState, "printError" | "error">): string {
  if (state.printError) {
    // Bambu's own words when it has them ("Spaghetti defects were detected…"); cancels keep the code endedOf looks for.
    const alert = printErrorAlert(state.printError);
    return alert && !alert.words.startsWith("The printer reported error") ? `${alert.words} (${alert.code})` : `The printer stopped the print (error ${state.printError.toString(16).toUpperCase().padStart(8, "0")}).`;
  }
  // Klipper's firmware shutdown carries its own words; those are real failures.
  return state.error ?? "The print was stopped on the printer.";
}

/** How a run ends when the printer let go of it without saying (idle, or another job). */
function lapsed(open: OpenRun): RunAction & { kind: "close" } {
  const done = (open.percent ?? 0) >= NEARLY_DONE;
  return {
    kind: "close",
    status: done ? "printed" : "cancelled",
    error: done ? null : "The print was stopped on the printer.",
    progress: { ...open, percent: done ? 100 : open.percent },
  };
}

export function decide(open: OpenRun | null, state: PrinterState): RunAction[] {
  // Offline, connecting and errors say nothing about the print: a reboot or a wifi blip must not end it.
  if (state.connection !== "online" || !state.gcodeState) return [];
  const g = state.gcodeState;
  const running = RUNNING_STATES.has(g);
  const status: RunProgress["status"] = g === "PAUSE" ? "paused" : "printing";

  if (!open) {
    if (running && state.subtask) return [{ kind: "open", subtask: state.subtask, progress: progressOf(state, status) }];
    return [];
  }

  // Another job than the open run's: the old one is over.
  const other = state.subtask !== null && state.subtask !== open.subtask;
  if (other) {
    const actions: RunAction[] = [lapsed(open)];
    if (running) actions.push({ kind: "open", subtask: state.subtask!, progress: progressOf(state, status) });
    return actions;
  }

  if (running) {
    const next = progressOf(state, status);
    const statusChanged = next.status !== open.status;
    // Reports without a number (the printer is still preparing) keep what we had.
    const merged: RunProgress = {
      status: next.status,
      percent: next.percent ?? open.percent,
      layer: next.layer ?? open.layer,
      totalLayers: next.totalLayers ?? open.totalLayers,
      remainingMinutes: next.remainingMinutes ?? open.remainingMinutes,
    };
    const same = !statusChanged && merged.percent === open.percent && merged.layer === open.layer && merged.totalLayers === open.totalLayers && merged.remainingMinutes === open.remainingMinutes;
    return same ? [] : [{ kind: "update", progress: merged, statusChanged }];
  }

  if (g === "FINISH") return [{ kind: "close", status: "printed", error: null, progress: { ...open, percent: 100, remainingMinutes: 0 } }];
  if (g === "FAILED") {
    const words = failureWords(state);
    const ended = endedOf("failed", words);
    return [{ kind: "close", status: ended === "cancelled" ? "cancelled" : "failed", error: ended === "cancelled" ? null : words, progress: open }];
  }
  if (g === "IDLE") return [lapsed(open)];
  return [];
}

/** The filaments a print outside the portal uses, from what the printer says is loaded. */
export function filamentsFromState(kind: "bambu" | "moonraker" | "prusalink" | undefined, state: PrinterState): RunFilament[] {
  const entry = (type: string | null, colour: string | null): RunFilament => ({ type: type || null, colourHex: colour ? colour.toLowerCase().slice(0, 7) : null, grams: null });
  if (kind === "moonraker" || (kind === undefined && state.toolheads?.length)) {
    const heads = state.toolheads ?? [];
    const used = heads.filter((t) => t.filament && (t.filament.type || t.filament.colour));
    // A toolchanger is mostly one head at a time; the active one when it says, else all that hold filament.
    const active = used.filter((t) => t.active);
    return (active.length ? active : used).map((t) => entry(t.filament!.type, t.filament!.colour));
  }
  if (kind === "bambu" || state.trays.length) {
    const loaded = state.trays.filter((t) => t.type || t.colour);
    const now = state.trayNow === null ? undefined : loaded.find((t) => t.index === state.trayNow);
    return (now ? [now] : loaded).map((t) => entry(t.type, t.colour));
  }
  return [];
}

/** The newest plate wins when two share a task name. */
export function pickPlate<T extends { taskName: string | null; sentAt: Date | null }>(plates: T[], subtask: string): T | null {
  return (
    plates
      .filter((p) => p.taskName === subtask)
      .sort((a, b) => (b.sentAt?.getTime() ?? 0) - (a.sentAt?.getTime() ?? 0))[0] ?? null
  );
}
