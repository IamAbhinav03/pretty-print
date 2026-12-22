import { TransactionRollbackError, and, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import { getLink } from "@server/bambu/monitor";
import { sendCommand, uploadAndPrint } from "@server/bambu/send";
import { db } from "@server/db";
import { jobs, plateJobs, plates, printers } from "@server/db/schema";
import { announce } from "@server/events";
import { HttpError, adminOnly, body, idParam, notFound, sendFile, viewer } from "@server/http";
import { plateRef } from "@server/jobs";
import { carryJobs, getPlate, listPlates, runSlice, toPlateDetail, type PlateRow } from "@server/plates";
import { dataPath, removeStored, savePicture } from "@server/storage";
import type { NewPlateInput, SendInput } from "@shared/api";
import { FILAMENT_IDS, colourOf } from "@shared/filaments";
import { BED_TYPES, PrintSettingsSchema } from "@shared/print-settings";
import { AUTO_CARRIES, PLATE_CARRIES, SETTABLE_PLATE_STATUSES } from "@shared/status";

const Triangles = z.array(z.number().int().nonnegative()).max(2_000_000);

const NewPlate = z.object({
  printerId: z.number().int().positive(),
  processPreset: z.string().min(1).max(200),
  filamentPreset: z.string().min(1).max(200),
  filament: z.enum(FILAMENT_IDS),
  colourName: z.string().min(1, "Pick a colour."),
  bedType: z.enum(BED_TYPES),
  settings: PrintSettingsSchema,
  notes: z.string().trim().max(1000).default(""),
  items: z
    .array(
      z.object({
        jobId: z.number().int().positive(),
        matrices: z.array(z.array(z.number().finite()).length(16)).min(1).max(50),
        paint: z.object({ enforce: Triangles, block: Triangles }),
      }),
    )
    .min(1, "Put at least one print on the plate.")
    .max(60, "That is more than one plate can hold."),
}) satisfies z.ZodType<NewPlateInput, unknown>;

const NewStatus = z.object({ status: z.enum(SETTABLE_PLATE_STATUSES) });

const Send = z.object({
  /** ams_mapping index (unit × 4 + slot, 254 external), or null for no AMS. */
  amsTray: z.number().int().min(0).max(255).nullable(),
  bedLevelling: z.boolean(),
  flowCali: z.boolean(),
  timelapse: z.boolean(),
}) satisfies z.ZodType<SendInput, unknown>;

const IDLE = new Set(["IDLE", "FINISH", "FAILED"]);

async function need(id: number): Promise<PlateRow> {
  const plate = await getPlate(id);
  if (!plate) throw notFound();
  return plate;
}

/**
 * Take jobs out of the queue for a plate. Only jobs still waiting can go, so
 * two admins cannot plate the same job at once. Rolls back and answers 409
 * when some are gone.
 */
async function claiming<T>(jobIds: number[], then: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>): Promise<T> {
  try {
    return await db.transaction(async (tx) => {
      const claimed = await tx
        .update(jobs)
        .set({ status: "slicing", remarks: null, rejectedAt: null })
        .where(and(inArray(jobs.id, jobIds), eq(jobs.status, "in_review")))
        .returning({ id: jobs.id });
      if (claimed.length !== jobIds.length) tx.rollback();
      return then(tx);
    });
  } catch (error) {
    if (error instanceof TransactionRollbackError) {
      throw new HttpError(409, "Some of these prints have left the queue. Go back and pick again.");
    }
    throw error;
  }
}

export const plateRoutes = new Hono()
  .use(adminOnly)

  .get("/", async (c) => c.json(await listPlates()))

  .post("/", async (c) => {
    const data = await body(c, NewPlate);
    const [printer] = await db.select().from(printers).where(eq(printers.id, data.printerId)).limit(1);
    if (!printer) throw new HttpError(400, "That printer no longer exists.");
    const colour = colourOf(data.filament, data.colourName);
    if (!colour) throw new HttpError(400, "Pick a colour.", { colourName: "Pick a colour." });
    const admin = await viewer(c);

    const id = await claiming(
      data.items.map((i) => i.jobId),
      async (tx) => {
        const [plate] = await tx
          .insert(plates)
          .values({
            printerId: printer.id,
            createdBy: admin.id,
            processPreset: data.processPreset,
            filamentPreset: data.filamentPreset,
            material: data.filament,
            colourName: colour.name,
            colourHex: colour.hex,
            bedType: data.bedType,
            settings: data.settings,
            arrange: false,
            notes: data.notes,
          })
          .returning({ id: plates.id });
        await tx.insert(plateJobs).values(
          data.items.map((item, position) => ({
            plateId: plate!.id,
            jobId: item.jobId,
            copies: item.matrices.length,
            placement: { matrices: item.matrices, paint: item.paint },
            position,
          })),
        );
        return plate!.id;
      },
    );
    void runSlice(id);
    announce("plates", "jobs");
    return c.json(toPlateDetail(await need(id)), 201);
  })

  .get("/:id", async (c) => c.json(toPlateDetail(await need(idParam(c)))))

  /** An admin sets a plate's status directly, and its jobs follow. No printer starts or stops. */
  .patch("/:id/status", async (c) => {
    const id = idParam(c);
    const { status } = await body(c, NewStatus);
    const plate = await need(id);
    if (status === "ready" && !plate.outputPath) throw new HttpError(409, "It has not been sliced yet, so it cannot be ready.");
    await db.transaction(async (tx) => {
      await tx
        .update(plates)
        .set({
          status,
          ...(status === "ready" ? { printError: null, taskName: null, sentAt: null, finishedAt: null } : {}),
          ...(status === "printed" || status === "failed" ? { finishedAt: new Date() } : {}),
          ...(status === "failed" && plate.outputPath && !plate.printError ? { printError: "Marked as failed by an admin." } : {}),
        })
        .where(eq(plates.id, id));
      await carryJobs(tx, id, PLATE_CARRIES[status]!);
    });
    announce("plates", "jobs");
    return c.json(toPlateDetail(await need(id)));
  })

  /** A failed plate, again: slice it if slicing failed, or make it ready to print if the print did. */
  .post("/:id/retry", async (c) => {
    const id = idParam(c);
    const plate = await need(id);
    if (plate.status !== "failed") throw new HttpError(409, "Only a failed plate can be tried again.");
    if (plate.outputPath) {
      await db.transaction(async (tx) => {
        await tx.update(plates).set({ status: "ready", printError: null, taskName: null, sentAt: null, finishedAt: null }).where(eq(plates.id, id));
        await carryJobs(tx, id, PLATE_CARRIES.ready!);
      });
    } else {
      await claiming(
        plate.items.map((i) => i.jobId),
        (tx) => tx.update(plates).set({ status: "slicing", error: null, errorDetail: null }).where(eq(plates.id, id)),
      );
      void runSlice(id);
    }
    announce("plates", "jobs");
    return c.json(toPlateDetail(await need(id)));
  })

  /**
   * Upload a ready plate's file to its printer and start it. The plate is
   * "sending" until the printer reports it running; the tracker takes over.
   */
  .post("/:id/send", async (c) => {
    const plate = await need(idParam(c));
    const options = await body(c, Send);
    if (plate.status !== "ready" || !plate.outputPath) throw new HttpError(409, "Only a ready plate can be sent.");
    const { printer } = plate;
    if (!printer.host || !printer.accessCode || !printer.serial) throw new HttpError(409, `The ${printer.name} is not set up yet. Add its details on the Printers page.`);
    const link = getLink(printer.id);
    if (!link || link.state.connection !== "online") throw new HttpError(409, `The ${printer.name} is not answering right now.`);
    if (!IDLE.has(link.state.gcodeState ?? "IDLE")) throw new HttpError(409, `The ${printer.name} is busy with another print.`);

    // Claim the plate first, so a double click cannot send it twice.
    const taskName = plateRef(plate.id);
    const claimed = await db
      .update(plates)
      .set({ status: "sending", taskName, amsTray: options.amsTray, printError: null, sentAt: new Date() })
      .where(and(eq(plates.id, plate.id), eq(plates.status, "ready")))
      .returning({ id: plates.id });
    if (claimed.length === 0) throw new HttpError(409, "Someone else is already sending this plate.");
    announce("plates");
    try {
      await uploadAndPrint(link, {
        host: printer.host,
        accessCode: printer.accessCode,
        localFile: dataPath(plate.outputPath),
        taskName,
        bedType: plate.bedType,
        ...options,
      });
    } catch (error) {
      await db
        .update(plates)
        .set({ status: "ready", taskName: null, sentAt: null })
        .where(and(eq(plates.id, plate.id), eq(plates.status, "sending")));
      announce("plates");
      throw new HttpError(502, (error as Error).message || "Sending failed.");
    }
    return c.json(toPlateDetail(await need(plate.id)));
  })

  /** Pause, resume or stop the plate that is on the printer now. */
  .post("/:id/control", async (c) => {
    const plate = await need(idParam(c));
    const { action } = await body(c, z.object({ action: z.enum(["pause", "resume", "stop"]) }));
    if (!["sending", "printing"].includes(plate.status)) throw new HttpError(409, "This plate is not printing.");
    const link = getLink(plate.printerId);
    if (!link || link.state.connection !== "online") throw new HttpError(409, "The printer is not answering right now.");
    if (link.state.subtask !== plate.taskName) throw new HttpError(409, "The printer is running something else. Use its own screen.");
    try {
      await sendCommand(link, action);
    } catch (error) {
      throw new HttpError(502, (error as Error).message);
    }
    if (action === "stop") {
      // The printer reports FAILED after a stop; say so now, so the page agrees at once.
      await db.transaction(async (tx) => {
        await tx.update(plates).set({ status: "failed", printError: "Stopped from here.", finishedAt: new Date() }).where(eq(plates.id, plate.id));
        await carryJobs(tx, plate.id, AUTO_CARRIES.stopped);
      });
      announce("plates", "jobs");
    }
    return c.json(toPlateDetail(await need(plate.id)));
  })

  /** The sliced plate, to download. */
  .get("/:id/file", async (c) => {
    const plate = await need(idParam(c));
    if (!plate.outputPath) throw notFound();
    return sendFile(dataPath(plate.outputPath), {
      "content-type": "application/vnd.ms-package.3dmanufacturing-3dmodel+xml",
      "content-disposition": `attachment; filename="${plateRef(plate.id)}-${plate.printer.name}.gcode.3mf"`,
      "cache-control": "private, no-store",
    });
  })

  .get("/:id/picture", async (c) => {
    const plate = await need(idParam(c));
    if (!plate.thumbPath) throw notFound();
    return sendFile(dataPath(plate.thumbPath), { "content-type": "image/png", "cache-control": "private, max-age=31536000, immutable" });
  })

  .put("/:id/picture", async (c) => {
    const plate = await need(idParam(c));
    const path = savePicture(`plate-${plate.id}`, new Uint8Array(await c.req.arrayBuffer()));
    await db.update(plates).set({ thumbPath: path }).where(eq(plates.id, plate.id));
    if (plate.thumbPath) removeStored(plate.thumbPath);
    announce("plates");
    return c.json({ ok: true });
  });

/** Slice whatever was mid-slice when the server last stopped. */
export async function resumeSlicing() {
  const rows = await db.select({ id: plates.id }).from(plates).where(eq(plates.status, "slicing"));
  for (const { id } of rows) await runSlice(id);
}
