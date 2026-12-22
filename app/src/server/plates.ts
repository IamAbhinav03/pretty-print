import { and, asc, desc, eq, inArray, notInArray, sql } from "drizzle-orm";

import { getLink } from "@server/bambu/monitor";
import { db, type Db } from "@server/db";
import { jobs, plateJobs, plates, printers, users, type Job, type Plate, type PlateJob, type Printer } from "@server/db/schema";
import { announce } from "@server/events";
import { jobRef, plateRef, versionOf } from "@server/jobs";
import { SlicerError, slicePlate } from "@server/slicer";
import type { PlateDetail, PlateView } from "@shared/api";
import { PRINTER_BEDS, DEFAULT_PRINTER, type PrinterId } from "@shared/geometry/printers";
import { toBambuOverrides } from "@shared/print-settings";
import { AUTO_CARRIES, type JobStatus } from "@shared/status";

export const bedOf = (printer: Pick<Printer, "model">): PrinterId =>
  (Object.keys(PRINTER_BEDS) as PrinterId[]).find((id) => PRINTER_BEDS[id].name === printer.model) ?? DEFAULT_PRINTER;

export function listPrinters(): Promise<Printer[]> {
  return db.select().from(printers).orderBy(asc(printers.id));
}

export type PlateRow = Plate & { printer: Printer; items: Array<PlateJob & { job: Job; owner: string }> };

async function withItems(rows: Plate[]): Promise<PlateRow[]> {
  if (rows.length === 0) return [];
  const [allPrinters, items] = await Promise.all([
    listPrinters(),
    db
      .select({ item: plateJobs, job: jobs, owner: users.name })
      .from(plateJobs)
      .innerJoin(jobs, eq(jobs.id, plateJobs.jobId))
      .innerJoin(users, eq(users.id, jobs.userId))
      .where(inArray(plateJobs.plateId, rows.map((r) => r.id)))
      .orderBy(asc(plateJobs.position)),
  ]);
  return rows.map((plate) => ({
    ...plate,
    printer: allPrinters.find((p) => p.id === plate.printerId)!,
    items: items.filter((i) => i.item.plateId === plate.id).map((i) => ({ ...i.item, job: i.job, owner: i.owner })),
  }));
}

export async function getPlate(id: number): Promise<PlateRow | null> {
  const rows = await db.select().from(plates).where(eq(plates.id, id)).limit(1);
  return (await withItems(rows))[0] ?? null;
}

export function toPlateView(plate: PlateRow): PlateView {
  const { printer } = plate;
  return {
    id: plate.id,
    ref: plateRef(plate.id),
    status: plate.status,
    printer: { id: printer.id, name: printer.name, bed: bedOf(printer), connected: getLink(printer.id)?.state.connection === "online" },
    filament: plate.material,
    colourName: plate.colourName,
    colourHex: plate.colourHex,
    processPreset: plate.processPreset,
    filamentPreset: plate.filamentPreset,
    bedType: plate.bedType,
    settings: plate.settings,
    notes: plate.notes,
    grams: plate.grams,
    seconds: plate.seconds,
    supportUsed: plate.supportUsed,
    hasFile: Boolean(plate.outputPath),
    taskName: plate.taskName,
    error: plate.error,
    errorDetail: plate.errorDetail,
    printError: plate.printError,
    pictureUrl: plate.thumbPath ? `/api/plates/${plate.id}/picture?v=${versionOf(plate.thumbPath)}` : null,
    items: plate.items.map(({ job, copies, owner }) => ({
      jobId: job.id,
      ref: jobRef(job.id),
      title: job.title,
      owner,
      status: job.status,
      copies,
      quantity: job.quantity,
      pictureUrl: job.thumbPath ? `/api/jobs/${job.id}/picture?v=${versionOf(job.thumbPath)}` : null,
    })),
    createdAt: plate.createdAt.toISOString(),
  };
}

export function toPlateDetail(plate: PlateRow): PlateDetail {
  return {
    ...toPlateView(plate),
    exact: plate.items.every((i) => (i.placement.matrices?.length ?? 0) === i.copies),
    placements: plate.items.map((i) => ({ jobId: i.jobId, copies: i.copies, placement: i.placement })),
  };
}

/** Newest first. Plates that were taken apart are gone as far as anyone cares. */
export async function listPlates(): Promise<PlateView[]> {
  const rows = await db.select().from(plates).where(notInArray(plates.status, ["cancelled"])).orderBy(desc(plates.id)).limit(200);
  return (await withItems(rows)).map(toPlateView);
}

/**
 * Move a plate's jobs along with it: only those in one of the `from` states.
 * A job counts as printed only once no other plate still has copies of it to do.
 */
export async function carryJobs(tx: Db, plateId: number, carry: { from: readonly JobStatus[]; to: JobStatus }) {
  const items = await tx.select({ jobId: plateJobs.jobId }).from(plateJobs).where(eq(plateJobs.plateId, plateId));
  let ids = items.map((i) => i.jobId);
  if (carry.to === "printed" && ids.length) {
    const elsewhere = await tx
      .select({ jobId: plateJobs.jobId })
      .from(plateJobs)
      .innerJoin(plates, eq(plates.id, plateJobs.plateId))
      .where(and(inArray(plateJobs.jobId, ids), sql`${plates.id} <> ${plateId}`, inArray(plates.status, ["slicing", "ready", "sending", "printing"])));
    const busy = new Set(elsewhere.map((e) => e.jobId));
    ids = ids.filter((id) => !busy.has(id));
  }
  if (ids.length === 0) return;
  await tx
    .update(jobs)
    .set({ status: carry.to })
    .where(and(inArray(jobs.id, ids), inArray(jobs.status, [...carry.from])));
}

/**
 * Slice a plate that is in the "slicing" state and record the outcome. Runs
 * in the background, so nothing here throws. If an admin moved the plate or
 * a job by hand meanwhile, their choice stands.
 */
export async function runSlice(plateId: number) {
  const plate = await getPlate(plateId);
  if (!plate || plate.status !== "slicing") return;
  try {
    const result = await slicePlate({
      objects: plate.items.map(({ job, copies, placement }) => ({
        file: job.modelPath,
        name: job.title,
        ...(placement.matrices?.length ? { transforms: placement.matrices } : { transform: placement.matrix }),
        paint: placement.paint,
        copies,
        filament: 1,
      })),
      machine: plate.printer.machinePreset,
      process: plate.processPreset,
      filaments: [plate.filamentPreset],
      bedType: plate.bedType,
      overrides: toBambuOverrides(plate.settings),
      arrange: plate.arrange,
      output: `plates/plate-${plate.id}.3mf`,
    });
    await db.transaction(async (tx) => {
      const moved = await tx
        .update(plates)
        .set({
          status: "ready",
          outputPath: result.output,
          outputBytes: result.bytes,
          grams: result.grams,
          seconds: Math.round(result.seconds),
          plateCount: result.plates,
          supportUsed: result.supportUsed,
          warnings: result.warnings,
          error: null,
          errorDetail: null,
          slicedAt: new Date(),
        })
        .where(and(eq(plates.id, plate.id), eq(plates.status, "slicing")))
        .returning({ id: plates.id });
      if (moved.length) await carryJobs(tx, plate.id, AUTO_CARRIES.sliced);
    });
  } catch (error) {
    const message = error instanceof SlicerError ? error.message : "Slicing stopped unexpectedly.";
    const detail = error instanceof SlicerError ? (error.detail ?? null) : String(error);
    console.error(`[plates] slicing ${plateRef(plate.id)} failed:`, message, detail ?? "");
    await db.transaction(async (tx) => {
      const moved = await tx
        .update(plates)
        .set({ status: "failed", error: message, errorDetail: detail })
        .where(and(eq(plates.id, plate.id), eq(plates.status, "slicing")))
        .returning({ id: plates.id });
      // The jobs did nothing wrong: back in the queue for another try.
      if (moved.length) await carryJobs(tx, plate.id, AUTO_CARRIES.sliceFailed);
    });
  }
  announce("plates", "jobs");
}
