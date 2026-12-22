import { and, eq, inArray } from "drizzle-orm";

import { db } from "@server/db";
import { plates } from "@server/db/schema";
import { announce } from "@server/events";
import { carryJobs } from "@server/plates";
import type { PrinterState } from "@shared/printer-state";
import { AUTO_CARRIES, type PlateStatus } from "@shared/status";

import { onPrinterState } from "./monitor";

/**
 * Follows each printer's reports and moves the matching plate (and its
 * jobs) along: sending → printing → printed, or failed. A report belongs
 * to a plate when its subtask_name is the plate's task name.
 */
const RUNNING = new Set(["PREPARE", "RUNNING", "PAUSE", "SLICING"]);

export function startTracker() {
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
  let carry: (typeof AUTO_CARRIES)["started" | "finished" | "stopped"] | null = null;
  const patch: Partial<typeof plates.$inferInsert> = {};

  if (RUNNING.has(state.gcodeState!) && plate.status === "sending") {
    status = "printing";
    carry = AUTO_CARRIES.started;
  } else if (state.gcodeState === "FINISH") {
    status = "printed";
    carry = AUTO_CARRIES.finished;
    patch.finishedAt = new Date();
  } else if (state.gcodeState === "FAILED") {
    status = "failed";
    carry = AUTO_CARRIES.stopped;
    patch.finishedAt = new Date();
    patch.printError = state.printError
      ? `The printer stopped the print (error ${state.printError.toString(16).toUpperCase().padStart(8, "0")}).`
      : "The print was stopped on the printer.";
  }
  if (!status || !carry) return;
  const follow = carry;

  await db.transaction(async (tx) => {
    await tx.update(plates).set({ status, ...patch }).where(eq(plates.id, plate.id));
    await carryJobs(tx, plate.id, follow);
  });
  announce("plates", "jobs");
  console.log(`[tracker] plate ${plate.id}: ${plate.status} → ${status}`);
}
