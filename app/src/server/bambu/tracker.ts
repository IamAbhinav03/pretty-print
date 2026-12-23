import { and, eq, inArray } from "drizzle-orm";

import { db } from "@server/db";
import { plates, type PlateProgress } from "@server/db/schema";
import { announce } from "@server/events";
import type { PrinterState } from "@shared/printer-state";
import type { PlateStatus } from "@shared/status";

import { onPrinterState } from "./monitor";

/**
 * Follows each printer's reports and moves the matching plate along:
 * sending → printing → printed, or failed, keeping its progress on the way.
 * A report belongs to a plate when its subtask_name is the plate's task name.
 * Jobs follow by themselves: their progress is worked out from their plates.
 */
const RUNNING = new Set(["PREPARE", "RUNNING", "PAUSE", "SLICING"]);
/** Progress is written at most this often per plate; status changes always are. */
const PROGRESS_EVERY_MS = 10_000;

/** The last report acted on, per printer: the same one twice is skipped. */
const seen = new Map<string, string>();
/** The plate each printer was last seen running, to notice one stopped on the printer's own screen. */
const running = new Map<string, string>();

/** After a manual sync: act on the printer's next report even if it says nothing new. */
export function recheckPrinter(printerId: string) {
  seen.delete(printerId);
}

export function startTracker() {
  const queue = new Map<string, Promise<void>>();
  const lastProgress = new Map<string, { at: number; key: string }>();
  const later = (printerId: string, work: () => Promise<void>) => {
    // One update at a time per printer, in report order.
    const next = (queue.get(printerId) ?? Promise.resolve()).then(work).catch((error) => console.error(`[tracker] printer ${printerId}:`, error));
    queue.set(printerId, next);
  };

  onPrinterState((printerId, state) => {
    if (state.connection !== "online" || !state.gcodeState) return;
    // Idle with a plate of ours seen running on it: the print was cancelled on the printer (some go straight to idle).
    if (state.gcodeState === "IDLE") {
      const was = running.get(printerId);
      if (!was || seen.get(printerId) === "IDLE") return;
      seen.set(printerId, "IDLE");
      running.delete(printerId);
      later(printerId, () => stoppedOnPrinter(printerId, was));
      return;
    }
    if (!state.subtask) return;
    if (RUNNING.has(state.gcodeState)) running.set(printerId, state.subtask);
    else running.delete(printerId);
    const key = `${state.gcodeState}|${state.subtask}`;
    const progressKey = `${state.subtask}|${state.percent}|${state.layer}`;
    const last = lastProgress.get(printerId);
    const statusChanged = seen.get(printerId) !== key;
    const progressDue = RUNNING.has(state.gcodeState) && last?.key !== progressKey && Date.now() - (last?.at ?? 0) >= PROGRESS_EVERY_MS;
    if (!statusChanged && !progressDue) return;
    seen.set(printerId, key);
    if (progressDue) lastProgress.set(printerId, { at: Date.now(), key: progressKey });
    later(printerId, () => apply(printerId, state));
  });
}

/** The printer went idle in the middle of one of our plates: it was stopped there, so the plate failed. */
async function stoppedOnPrinter(printerId: string, taskName: string) {
  const stopped = await db
    .update(plates)
    .set({ status: "failed", printError: "The print was stopped on the printer.", finishedAt: new Date(), progress: null })
    .where(and(eq(plates.printerId, printerId), eq(plates.taskName, taskName), eq(plates.status, "printing")))
    .returning({ code: plates.code });
  if (stopped.length === 0) return;
  announce("plates", "jobs", "queue");
  console.log(`[tracker] plate ${stopped[0]!.code}: printing → failed (printer went idle)`);
}

async function apply(printerId: string, state: PrinterState) {
  const [plate] = await db
    .select()
    .from(plates)
    .where(and(eq(plates.printerId, printerId), eq(plates.taskName, state.subtask!), inArray(plates.status, ["sending", "printing"])))
    .limit(1);
  if (!plate) return;

  const progress: PlateProgress = { percent: state.percent, layer: state.layer, totalLayers: state.totalLayers, remainingMinutes: state.remainingMinutes };
  let status: PlateStatus | null = null;
  const patch: Partial<typeof plates.$inferInsert> = {};

  if (RUNNING.has(state.gcodeState!)) {
    if (plate.status === "sending") status = "printing";
    patch.progress = progress;
  } else if (state.gcodeState === "FINISH") {
    status = "printed";
    patch.finishedAt = new Date();
    patch.progress = null;
  } else if (state.gcodeState === "FAILED") {
    status = "failed";
    patch.finishedAt = new Date();
    patch.progress = null;
    patch.printError = state.printError
      ? `The printer stopped the print (error ${state.printError.toString(16).toUpperCase().padStart(8, "0")}).`
      : "The print was stopped on the printer.";
  }
  if (!status && !patch.progress) return;

  await db
    .update(plates)
    .set({ ...(status ? { status } : {}), ...patch })
    .where(eq(plates.id, plate.id));
  announce(...(status ? (["plates", "jobs", "queue"] as const) : (["plates"] as const)));
  if (status) console.log(`[tracker] plate ${plate.code}: ${plate.status} → ${status}`);
}
