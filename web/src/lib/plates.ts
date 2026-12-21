import "server-only";

import { asc, desc, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { jobs, plateJobs, plates, printers, type Job, type Plate, type PlateJob, type Printer } from "@/lib/db/schema";
import { toBambuOverrides } from "@/lib/print-settings";
import { SlicerError, slicePlate } from "@/lib/slicer";

/** The display reference of a plate, e.g. PL-7. */
export function plateRef(id: number) {
  return `PL-${id}`;
}

export function listPrinters(): Promise<Printer[]> {
  return db.select().from(printers).orderBy(asc(printers.id));
}

export type PlateWithJobs = Plate & {
  printer: Printer;
  items: Array<PlateJob & { job: Job }>;
};

export async function getPlate(id: number): Promise<PlateWithJobs | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const [plate] = await db.select().from(plates).where(eq(plates.id, id)).limit(1);
  if (!plate) return null;
  const [printer] = await db.select().from(printers).where(eq(printers.id, plate.printerId)).limit(1);
  const rows = await db
    .select({ item: plateJobs, job: jobs })
    .from(plateJobs)
    .innerJoin(jobs, eq(jobs.id, plateJobs.jobId))
    .where(eq(plateJobs.plateId, id))
    .orderBy(asc(plateJobs.position));
  return { ...plate, printer: printer!, items: rows.map((r) => ({ ...r.item, job: r.job })) };
}

/** Newest first, each with its printer and how many jobs and pieces it holds. */
export async function listPlates() {
  const rows = await db.select().from(plates).orderBy(desc(plates.createdAt)).limit(200);
  if (rows.length === 0) return [];
  const printerRows = await listPrinters();
  const items = await db
    .select({ plateId: plateJobs.plateId, copies: plateJobs.copies, title: jobs.title })
    .from(plateJobs)
    .innerJoin(jobs, eq(jobs.id, plateJobs.jobId))
    .where(inArray(plateJobs.plateId, rows.map((r) => r.id)));
  return rows.map((plate) => {
    const mine = items.filter((i) => i.plateId === plate.id);
    return {
      ...plate,
      printer: printerRows.find((p) => p.id === plate.printerId)!,
      jobCount: mine.length,
      pieces: mine.reduce((n, i) => n + i.copies, 0),
      titles: mine.map((i) => i.title),
    };
  });
}

/**
 * Slice a plate that is in the "slicing" state and record the outcome.
 * Runs after the response (via after()), so nothing here throws: failures
 * are written to the plate, and its jobs go back to the queue.
 */
export async function runSlice(plateId: number) {
  const plate = await getPlate(plateId);
  if (!plate || plate.status !== "slicing") return;
  try {
    const result = await slicePlate({
      objects: plate.items.map(({ job, copies, placement }) => ({
        file: job.modelPath,
        name: job.title,
        transform: placement.matrix,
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
    await db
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
      .where(eq(plates.id, plate.id));
    await db
      .update(jobs)
      .set({ status: "approved" })
      .where(inArray(jobs.id, plate.items.map((i) => i.jobId)));
  } catch (error) {
    const message = error instanceof SlicerError ? error.message : "Slicing failed unexpectedly.";
    const detail = error instanceof SlicerError ? (error.detail ?? null) : String(error);
    console.error(`[plates] slicing ${plateRef(plate.id)} failed:`, message, detail ?? "");
    await db.update(plates).set({ status: "failed", error: message, errorDetail: detail }).where(eq(plates.id, plate.id));
    // The jobs did nothing wrong: put them back in the queue for another try.
    await db
      .update(jobs)
      .set({ status: "in_review" })
      .where(inArray(jobs.id, plate.items.map((i) => i.jobId)));
  }
}
