import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { jobs, plateJobs, plates, type PlateStatus } from "@/lib/db/schema";

import type { PrinterState } from "./link";
import { onPrinterState } from "./monitor";

/**
 * Follows each printer's reports and moves the matching plate (and its
 * jobs) along: sending → printing → printed, or failed. A report belongs
 * to a plate when its subtask_name is the plate's task name.
 */
const store = globalThis as unknown as { __ppTracker?: boolean };

const RUNNING = new Set(["PREPARE", "RUNNING", "PAUSE", "SLICING"]);

export function startTracker() {
  if (store.__ppTracker) return;
  store.__ppTracker = true;
  const seen = new Map<number, string>();
  const queue = new Map<number, Promise<void>>();

  onPrinterState((printerId, state) => {
    if (state.connection !== "online" || !state.subtask || !state.gcodeState) return;
    const key = `${state.gcodeState}|${state.subtask}`;
    if (seen.get(printerId) === key) return;
    seen.set(printerId, key);
    // One update at a time per printer, in report order.
    const next = (queue.get(printerId) ?? Promise.resolve())
      .then(() => apply(printerId, state))
      .catch((error) => console.error(`[tracker] printer ${printerId}:`, error));
    queue.set(printerId, next);
  });
}

async function apply(printerId: number, state: PrinterState) {
  const [plate] = await db
    .select()
    .from(plates)
    .where(and(eq(plates.printerId, printerId), eq(plates.taskName, state.subtask!), inArray(plates.status, ["sending", "printing"])))
    .limit(1);
  if (!plate) return;

  let status: PlateStatus | null = null;
  let jobStatus: "printing" | "printed" | "failed" | null = null;
  const patch: Partial<typeof plates.$inferInsert> = {};

  if (RUNNING.has(state.gcodeState!) && plate.status === "sending") {
    status = "printing";
    jobStatus = "printing";
  } else if (state.gcodeState === "FINISH") {
    status = "printed";
    jobStatus = "printed";
    patch.finishedAt = new Date();
  } else if (state.gcodeState === "FAILED") {
    status = "failed";
    jobStatus = "failed";
    patch.finishedAt = new Date();
    patch.printError = state.printError
      ? `The printer stopped the print (error ${state.printError.toString(16).toUpperCase().padStart(8, "0")}).`
      : "The print was stopped on the printer.";
  }
  if (!status) return;

  await db.transaction(async (tx) => {
    await tx.update(plates).set({ status, ...patch }).where(eq(plates.id, plate.id));
    const items = await tx.select({ jobId: plateJobs.jobId }).from(plateJobs).where(eq(plateJobs.plateId, plate.id));
    if (items.length && jobStatus) {
      await tx.update(jobs).set({ status: jobStatus }).where(inArray(jobs.id, items.map((i) => i.jobId)));
    }
  });
  console.log(`[tracker] plate ${plate.id}: ${plate.status} → ${status}`);
}
