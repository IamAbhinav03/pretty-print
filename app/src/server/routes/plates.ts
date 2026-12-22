import { and, eq } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { z } from "zod";

import { getLink } from "@server/bambu/monitor";
import { sendCommand, uploadAndPrint } from "@server/bambu/send";
import { db } from "@server/db";
import { plateObjects, plateParts, plates } from "@server/db/schema";
import { announce } from "@server/events";
import { HttpError, adminOnly, body, notFound, sendFile, viewer } from "@server/http";
import { normaliseCode } from "@server/ids";
import {
  claimCopies,
  getPlate,
  getPlateById,
  heldBy,
  inTransaction,
  insertPlate,
  listPlates,
  resolvePlateInput,
  runSlice,
  sliceDemo,
  slicingOf,
  toPlateDetail,
  wanted,
  writeContents,
  type PlateRow,
} from "@server/plates";
import { dataPath, removeStored, savePicture } from "@server/storage";
import type { ControlInput, NewPlateInput, NewPlatesInput, PlateStatusInput, SendInput } from "@shared/api";
import { FILAMENT_IDS } from "@shared/filaments";
import { BED_TYPES, PrintSettingsSchema } from "@shared/print-settings";
import { PLATE_COUNTS_AS } from "@shared/progress";
import { EDITABLE_PLATE_STATUSES, PLATE_STATUSES, SETTABLE_PLATE_STATUSES, type PlateStatus } from "@shared/status";

const Triangles = z.array(z.number().int().nonnegative()).max(2_000_000);
const MAX_OBJECTS = 200;

const PlateInput = z
  .object({
    printerCode: z.string().min(1, "Pick a printer."),
    processPreset: z.string().min(1).max(200),
    filamentPreset: z.string().min(1).max(200),
    filament: z.enum(FILAMENT_IDS, "Pick a material."),
    colourName: z.string().min(1, "Pick a colour."),
    bedType: z.enum(BED_TYPES),
    settings: PrintSettingsSchema,
    notes: z.string().trim().max(1000).default(""),
    parts: z
      .array(
        z.object({
          partId: z.uuid(),
          paint: z.object({ enforce: Triangles, block: Triangles }),
          matrices: z.array(z.array(z.number().finite()).length(16)).min(1, "Every part needs at least one copy.").max(MAX_OBJECTS),
        }),
      )
      .min(1, "Put at least one print on the plate.")
      .max(60, "That is more than one plate can hold."),
  })
  .refine((p) => p.parts.reduce((n, part) => n + part.matrices.length, 0) <= MAX_OBJECTS, {
    message: `${MAX_OBJECTS} objects at most on one plate.`,
  }) satisfies z.ZodType<NewPlateInput, unknown>;

const NewPlates = z.object({ plates: z.array(PlateInput).min(1, "Make at least one plate.").max(12, "12 plates at most at once.") }) satisfies z.ZodType<NewPlatesInput, unknown>;
const NewStatus = z.object({ status: z.enum(SETTABLE_PLATE_STATUSES) }) satisfies z.ZodType<PlateStatusInput, unknown>;
const Send = z.object({
  /** ams_mapping index (unit × 4 + slot, 254 external), or null for no AMS. */
  amsTray: z.number().int().min(0).max(255).nullable(),
  bedLevelling: z.boolean(),
  flowCali: z.boolean(),
  timelapse: z.boolean(),
}) satisfies z.ZodType<SendInput, unknown>;
const Control = z.object({ action: z.enum(["pause", "resume", "stop"]) }) satisfies z.ZodType<ControlInput, unknown>;

const IDLE = new Set(["IDLE", "FINISH", "FAILED"]);
const editable = (status: PlateStatus) => (EDITABLE_PLATE_STATUSES as readonly PlateStatus[]).includes(status);
const holds = (status: PlateStatus) => PLATE_COUNTS_AS[status] != null;

async function need(c: Context): Promise<PlateRow> {
  const plate = await getPlate(normaliseCode(c.req.param("code") ?? ""));
  if (!plate) throw notFound();
  return plate;
}

const detail = async (id: string) => toPlateDetail((await getPlateById(id))!);

/** Lock a plate's row for the rest of the transaction, and read its status as it is now. */
async function lock(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], id: string) {
  const [row] = await tx.select({ status: plates.status, revision: plates.revision }).from(plates).where(eq(plates.id, id)).for("update");
  if (!row) throw notFound();
  return row;
}

/** Take a plate apart: its copies go back to waiting. Not while it prints, and not once printed. */
async function takeApart(plate: PlateRow) {
  if (["sending", "printing"].includes(plate.status)) throw new HttpError(409, "It is on the printer. Stop the print first.");
  if (plate.status === "printed") throw new HttpError(409, "It has been printed, so it stays as a record.");
  await db.update(plates).set({ status: "cancelled", progress: null }).where(eq(plates.id, plate.id));
}

export const plateRoutes = new Hono()
  .use(adminOnly)

  .get("/", async (c) => {
    const status = c.req.query("status");
    if (status && !(PLATE_STATUSES as readonly string[]).includes(status)) throw new HttpError(400, "No such plate status.");
    return c.json(await listPlates({ status: status as PlateStatus | undefined, includeCancelled: c.req.query("include") === "cancelled" }));
  })

  /** One or more plates at once (one per material and colour), each sliced in the background. */
  .post("/", async (c) => {
    const data = await body(c, NewPlates);
    const admin = await viewer(c);
    const resolved = await Promise.all(data.plates.map(resolvePlateInput));
    const ids = await inTransaction(async (tx) => {
      await claimCopies(tx, wanted(data.plates));
      const made: string[] = [];
      for (const [i, input] of data.plates.entries()) {
        const { printer, colour } = resolved[i]!;
        const row = await insertPlate(tx, {
          printerId: printer.id,
          createdBy: admin.id,
          processPreset: input.processPreset,
          filamentPreset: input.filamentPreset,
          material: input.filament,
          colourName: colour.name,
          colourHex: colour.hex,
          bedType: input.bedType,
          settings: input.settings,
          notes: input.notes,
        });
        await writeContents(tx, row.id, input.parts);
        made.push(row.id);
      }
      return made;
    });
    for (const id of ids) void runSlice(id);
    announce("plates", "jobs", "queue");
    return c.json(await Promise.all(ids.map(detail)), 201);
  })

  .get("/:code", async (c) => c.json(toPlateDetail(await need(c))))

  /** Change a plate that has not started printing: everything on it, and its settings. It is sliced again. */
  .put("/:code", async (c) => {
    const plate = await need(c);
    if (!editable(plate.status)) throw new HttpError(409, "It is printing or printed, so it cannot be changed.");
    const input = await body(c, PlateInput);
    const { printer, colour } = await resolvePlateInput(input);
    await inTransaction(async (tx) => {
      const locked = await lock(tx, plate.id);
      if (!editable(locked.status)) throw new HttpError(409, "It started printing a moment ago, so it cannot be changed.");
      await claimCopies(tx, wanted([input]), plate.id);
      await tx.delete(plateObjects).where(eq(plateObjects.plateId, plate.id));
      await tx.delete(plateParts).where(eq(plateParts.plateId, plate.id));
      await writeContents(tx, plate.id, input.parts);
      await tx
        .update(plates)
        .set({
          printerId: printer.id,
          processPreset: input.processPreset,
          filamentPreset: input.filamentPreset,
          material: input.filament,
          colourName: colour.name,
          colourHex: colour.hex,
          bedType: input.bedType,
          settings: input.settings,
          notes: input.notes,
          status: "slicing",
          revision: locked.revision + 1,
          thumbPath: null,
          outputPath: null,
          outputBytes: null,
          grams: null,
          seconds: null,
          plateCount: null,
          supportUsed: null,
          warnings: null,
          error: null,
          errorDetail: null,
          printError: null,
          taskName: null,
          progress: null,
          slicedAt: null,
          sentAt: null,
          finishedAt: null,
        })
        .where(eq(plates.id, plate.id));
    });
    // The old picture and file show the plate as it was.
    if (plate.thumbPath) removeStored(plate.thumbPath);
    if (plate.outputPath) removeStored(plate.outputPath);
    void runSlice(plate.id);
    announce("plates", "jobs", "queue");
    return c.json(await detail(plate.id));
  })

  /** An admin sets a plate's status directly; its copies follow. No printer starts or stops. */
  .patch("/:code/status", async (c) => {
    const plate = await need(c);
    const { status } = await body(c, NewStatus);
    if (plate.status === "cancelled") throw new HttpError(409, "This plate was taken apart. Make a new one.");
    if (status === plate.status) return c.json(toPlateDetail(plate));
    if (status === "cancelled") {
      await takeApart(plate);
    } else {
      if (status === "ready" && !plate.outputPath && !plate.demo) throw new HttpError(409, "It has not been sliced yet, so it cannot be ready.");
      await inTransaction(async (tx) => {
        const locked = await lock(tx, plate.id);
        // Copies a failed plate let go of may have gone on another plate since.
        if (!holds(locked.status) && holds(status)) await claimCopies(tx, heldBy(plate), plate.id);
        await tx
          .update(plates)
          .set({
            status,
            ...(status === "ready" ? { printError: null, taskName: null, sentAt: null, finishedAt: null, progress: null } : {}),
            // Printed by hand, perhaps: an old slicing error no longer says anything.
            ...(status === "printing" ? { sentAt: plate.sentAt ?? new Date(), finishedAt: null, error: null, errorDetail: null } : {}),
            ...(status === "printed" ? { finishedAt: new Date(), progress: null, error: null, errorDetail: null } : {}),
            ...(status === "failed" ? { finishedAt: new Date(), progress: null, ...(plate.outputPath && !plate.printError ? { printError: "Marked as failed by an admin." } : {}) } : {}),
          })
          .where(eq(plates.id, plate.id));
      });
    }
    announce("plates", "jobs", "queue");
    return c.json(await detail(plate.id));
  })

  /** Take it apart: its copies are waiting again. */
  .delete("/:code", async (c) => {
    const plate = await need(c);
    if (plate.status === "cancelled") return c.json(toPlateDetail(plate));
    await takeApart(plate);
    announce("plates", "jobs", "queue");
    return c.json(await detail(plate.id));
  })

  /** Where its slice is up to: waiting in the slicer, how far through, or done. Asked every second while it slices. */
  .get("/:code/slicing", async (c) => {
    c.header("cache-control", "no-store");
    return c.json(await slicingOf(await need(c)));
  })

  /** Slice a demo plate for real, to preview it. It stays a demo plate, so the printer still turns it away. */
  .post("/:code/slice-demo", async (c) => {
    const plate = await need(c);
    await sliceDemo(plate);
    return c.json(await detail(plate.id), 202);
  })

  /** A failed plate, again: slice it if slicing failed, or make it ready to print if the print did. */
  .post("/:code/retry", async (c) => {
    const plate = await need(c);
    if (plate.status !== "failed") throw new HttpError(409, "Only a failed plate can be tried again.");
    const sliced = Boolean(plate.outputPath) || plate.demo;
    await inTransaction(async (tx) => {
      const locked = await lock(tx, plate.id);
      if (locked.status !== "failed") throw new HttpError(409, "Someone else already tried it again.");
      await claimCopies(tx, heldBy(plate), plate.id);
      await tx
        .update(plates)
        .set(
          sliced
            ? { status: "ready", printError: null, taskName: null, sentAt: null, finishedAt: null, progress: null }
            : { status: "slicing", error: null, errorDetail: null, finishedAt: null },
        )
        .where(eq(plates.id, plate.id));
    });
    if (!sliced) void runSlice(plate.id);
    announce("plates", "jobs", "queue");
    return c.json(await detail(plate.id));
  })

  /**
   * Upload a ready plate's file to its printer and start it. The plate is
   * "sending" until the printer reports it running; the tracker takes over.
   */
  .post("/:code/send", async (c) => {
    const plate = await need(c);
    const options = await body(c, Send);
    if (plate.status !== "ready") throw new HttpError(409, "Only a ready plate can be sent.");
    // A demo plate may have been sliced for a preview; it still belongs to nobody real.
    if (plate.demo) throw new HttpError(409, plate.outputPath ? "This is a demo plate: it was sliced for a preview only, so it is not sent to a printer." : "This is a demo plate: it was never really sliced, so there is nothing to send.");
    if (!plate.outputPath) {
      throw new HttpError(409, plate.demo ? "This is a demo plate: it was never really sliced, so there is nothing to send." : "It has no sliced file yet.");
    }
    const { printer } = plate;
    if (!printer.host || !printer.accessCode || !printer.serial) throw new HttpError(409, `The ${printer.name} is not set up yet. Add its details on the Printers page.`);
    const link = getLink(printer.id);
    if (!link || link.state.connection !== "online") throw new HttpError(409, `The ${printer.name} is not answering right now.`);
    if (!IDLE.has(link.state.gcodeState ?? "IDLE")) throw new HttpError(409, `The ${printer.name} is busy with another print.`);

    // Claim the plate first, so a double click cannot send it twice.
    const claimed = await db
      .update(plates)
      .set({ status: "sending", taskName: plate.code, amsTray: options.amsTray, printError: null, sentAt: new Date(), progress: null })
      .where(and(eq(plates.id, plate.id), eq(plates.status, "ready")))
      .returning({ id: plates.id });
    if (claimed.length === 0) throw new HttpError(409, "Someone else is already sending this plate.");
    announce("plates", "queue");
    try {
      await uploadAndPrint(link, {
        host: printer.host,
        accessCode: printer.accessCode,
        localFile: dataPath(plate.outputPath),
        taskName: plate.code,
        bedType: plate.bedType,
        ...options,
      });
    } catch (error) {
      await db
        .update(plates)
        .set({ status: "ready", taskName: null, sentAt: null })
        .where(and(eq(plates.id, plate.id), eq(plates.status, "sending")));
      announce("plates", "queue");
      throw new HttpError(502, (error as Error).message || "Sending failed.");
    }
    return c.json(await detail(plate.id));
  })

  /** Pause, resume or stop the plate that is on the printer now. */
  .post("/:code/control", async (c) => {
    const plate = await need(c);
    const { action } = await body(c, Control);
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
      await db.update(plates).set({ status: "failed", printError: "Stopped from here.", finishedAt: new Date(), progress: null }).where(eq(plates.id, plate.id));
      announce("plates", "jobs", "queue");
    }
    return c.json(await detail(plate.id));
  })

  /** The sliced plate, to download. */
  .get("/:code/file", async (c) => {
    const plate = await need(c);
    if (!plate.outputPath) throw notFound();
    return sendFile(dataPath(plate.outputPath), {
      "content-type": "application/vnd.ms-package.3dmanufacturing-3dmodel+xml",
      "content-disposition": `attachment; filename="${plate.code}-${plate.printer.name}.gcode.3mf"`,
      "cache-control": "private, no-store",
    });
  })

  .get("/:code/picture", async (c) => {
    const plate = await need(c);
    if (!plate.thumbPath) throw notFound();
    return sendFile(dataPath(plate.thumbPath), { "content-type": "image/png", "cache-control": "private, max-age=31536000, immutable" });
  })

  .put("/:code/picture", async (c) => {
    const plate = await need(c);
    const path = savePicture(`plate-${plate.code}`, new Uint8Array(await c.req.arrayBuffer()));
    await db.update(plates).set({ thumbPath: path }).where(eq(plates.id, plate.id));
    if (plate.thumbPath) removeStored(plate.thumbPath);
    announce("plates");
    return c.json({ ok: true });
  });
