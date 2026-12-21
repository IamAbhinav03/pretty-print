"use server";

import { TransactionRollbackError, and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { jobs, plateJobs, plates, printers } from "@/lib/db/schema";
import { currentUser } from "@/lib/jobs";
import { getPlate, runSlice } from "@/lib/plates";
import { BED_TYPES, PrintSettingsSchema } from "@/lib/print-settings";
import { getRole } from "@/lib/role";

const Placement = z.object({
  matrix: z.array(z.number().finite()).length(16),
  paint: z.object({
    enforce: z.array(z.number().int().nonnegative()).max(2_000_000),
    block: z.array(z.number().int().nonnegative()).max(2_000_000),
  }),
});

const NewPlate = z.object({
  printerId: z.number().int().positive(),
  processPreset: z.string().min(1).max(200),
  filamentPreset: z.string().min(1).max(200),
  material: z.string().min(1).max(40),
  colourName: z.string().trim().min(1).max(40),
  colourHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  bedType: z.enum(BED_TYPES),
  settings: PrintSettingsSchema,
  arrange: z.boolean(),
  notes: z.string().trim().max(1000).default(""),
  items: z
    .array(
      z.object({
        jobId: z.number().int().positive(),
        copies: z.number().int().min(1).max(50),
        placement: Placement,
      }),
    )
    .min(1, "Put at least one print on the plate.")
    .max(60, "That is more than one plate can hold."),
});

export type NewPlateInput = z.input<typeof NewPlate>;
export type PlateActionResult = { ok: false; error: string } | { ok: true };

/**
 * The end of the wizard: record the plate with every job's orientation and
 * paint, move the jobs out of the queue, and slice after the response.
 * Only jobs still in review can go on a plate, so two admins cannot plate
 * the same job twice.
 */
export async function createPlate(input: NewPlateInput): Promise<PlateActionResult> {
  if ((await getRole()) !== "admin") return { ok: false, error: "Only an admin can make plates." };
  const parsed = NewPlate.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Something in the plate is off." };
  const data = parsed.data;

  const [printer] = await db.select().from(printers).where(eq(printers.id, data.printerId)).limit(1);
  if (!printer) return { ok: false, error: "That printer no longer exists." };

  const admin = await currentUser();
  const jobIds = data.items.map((i) => i.jobId);

  const plateId = await db.transaction(async (tx) => {
    const claimed = await tx
      .update(jobs)
      .set({ status: "slicing" })
      .where(and(inArray(jobs.id, jobIds), eq(jobs.status, "in_review")))
      .returning({ id: jobs.id });
    if (claimed.length !== jobIds.length) {
      tx.rollback();
    }
    const [plate] = await tx
      .insert(plates)
      .values({
        printerId: printer.id,
        createdBy: admin.id,
        processPreset: data.processPreset,
        filamentPreset: data.filamentPreset,
        material: data.material,
        colourName: data.colourName,
        colourHex: data.colourHex,
        bedType: data.bedType,
        settings: data.settings,
        arrange: data.arrange,
        notes: data.notes,
      })
      .returning({ id: plates.id });
    await tx.insert(plateJobs).values(
      data.items.map((item, position) => ({
        plateId: plate!.id,
        jobId: item.jobId,
        copies: item.copies,
        placement: item.placement,
        position,
      })),
    );
    return plate!.id;
  }).catch((error: unknown) => {
    // drizzle signals tx.rollback() with an error; anything else is real.
    if (error instanceof TransactionRollbackError) return null;
    throw error;
  });

  if (plateId == null) {
    return { ok: false, error: "Some of these prints were already taken off the queue. Go back and pick again." };
  }

  after(() => runSlice(plateId));
  revalidatePath("/queue");
  revalidatePath("/plates");
  revalidatePath("/prints");
  redirect(`/plates/${plateId}?new=1`);
}

/** Slice a failed plate again, if its jobs are still free. */
export async function retryPlate(id: number): Promise<PlateActionResult> {
  if ((await getRole()) !== "admin") return { ok: false, error: "Only an admin can slice plates." };
  const plate = await getPlate(id);
  if (!plate || plate.status !== "failed") return { ok: false, error: "Only a failed plate can be sliced again." };
  const jobIds = plate.items.map((i) => i.jobId);
  const ok = await db.transaction(async (tx) => {
    const claimed = await tx
      .update(jobs)
      .set({ status: "slicing" })
      .where(and(inArray(jobs.id, jobIds), eq(jobs.status, "in_review")))
      .returning({ id: jobs.id });
    if (claimed.length !== jobIds.length) {
      tx.rollback();
    }
    await tx.update(plates).set({ status: "slicing", error: null, errorDetail: null }).where(eq(plates.id, id));
    return true;
  }).catch((error: unknown) => {
    if (error instanceof TransactionRollbackError) return false;
    throw error;
  });
  if (!ok) return { ok: false, error: "Some of its prints are on another plate or were sent back." };
  after(() => runSlice(id));
  revalidatePath(`/plates/${id}`);
  revalidatePath("/plates");
  revalidatePath("/queue");
  return { ok: true };
}

/**
 * Give up on a plate that has not been sent: its jobs return to the queue
 * with their review intact, ready to be plated again.
 */
export async function cancelPlate(id: number): Promise<PlateActionResult> {
  if ((await getRole()) !== "admin") return { ok: false, error: "Only an admin can cancel plates." };
  const plate = await getPlate(id);
  if (!plate || !["ready", "failed"].includes(plate.status)) {
    return { ok: false, error: "Only a sliced or failed plate can be cancelled." };
  }
  await db.transaction(async (tx) => {
    await tx.update(plates).set({ status: "cancelled" }).where(eq(plates.id, id));
    if (plate.status === "ready") {
      await tx
        .update(jobs)
        .set({ status: "in_review" })
        .where(and(inArray(jobs.id, plate.items.map((i) => i.jobId)), eq(jobs.status, "approved")));
    }
  });
  revalidatePath(`/plates/${id}`);
  revalidatePath("/plates");
  revalidatePath("/queue");
  revalidatePath("/prints");
  return { ok: true };
}

/** After a failed print: the plate stays as a record, its prints go back to the queue. */
export async function requeuePlate(id: number): Promise<PlateActionResult> {
  if ((await getRole()) !== "admin") return { ok: false, error: "Only an admin can requeue prints." };
  const plate = await getPlate(id);
  if (!plate || plate.status !== "failed" || !plate.printError) return { ok: false, error: "Only a failed print can be requeued." };
  const rows = await db
    .update(jobs)
    .set({ status: "in_review" })
    .where(and(inArray(jobs.id, plate.items.map((i) => i.jobId)), eq(jobs.status, "failed")))
    .returning({ id: jobs.id });
  if (rows.length === 0) return { ok: false, error: "Its prints were already moved on." };
  revalidatePath(`/plates/${id}`);
  revalidatePath("/queue");
  revalidatePath("/prints");
  return { ok: true };
}
