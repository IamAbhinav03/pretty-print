import fs from "node:fs";

import { and, eq, notInArray } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import { db } from "@server/db";
import { jobs } from "@server/db/schema";
import { announce } from "@server/events";
import { HttpError, adminOnly, body, idParam, notFound, sendFile, viewer } from "@server/http";
import { findJob, listJobs, viewJob, weighJob } from "@server/jobs";
import { SlicerError, canonicalMesh } from "@server/slicer";
import { dataPath, removeStored, savePicture } from "@server/storage";
import type { NewJobInput } from "@shared/api";
import { FILAMENT_IDS, colourOf } from "@shared/filaments";
import { SETTABLE_JOB_STATUSES } from "@shared/status";

const Size = z.object({ x: z.number(), y: z.number(), z: z.number() });

const NewJob = z.object({
  title: z.string().trim().min(1, "Give it a name.").max(120, "Keep the name under 120 letters."),
  quantity: z.number("How many do you need?").int("Whole numbers only.").min(1, "At least one.").max(50, "50 at most. Need more? Ask an admin."),
  note: z.string().trim().max(2000, "Keep the note under 2000 letters.").default(""),
  filament: z.enum(FILAMENT_IDS, "Pick a filament."),
  colourName: z.string().min(1, "Pick a colour."),
  upload: z.object({
    path: z.string().regex(/^uploads\/[0-9a-f-]{36}\.(stl|3mf)$/),
    name: z.string().min(1).max(200),
    bytes: z.number().int().positive(),
    format: z.enum(["stl", "3mf"]),
  }),
  size: Size.nullable(),
  grams: z.number().nonnegative().nullable(),
}) satisfies z.ZodType<NewJobInput, unknown>;

const NewStatus = z
  .object({
    status: z.enum(SETTABLE_JOB_STATUSES),
    remarks: z.string().trim().max(2000, "Keep the note under 2000 letters.").optional(),
  })
  .refine((s) => s.status !== "rejected" || (s.remarks?.length ?? 0) >= 4, {
    path: ["remarks"],
    message: "Say what needs fixing. It is all they will see.",
  });

export const jobRoutes = new Hono()
  .get("/", async (c) => c.json(await listJobs(await viewer(c))))

  .post("/", async (c) => {
    const data = await body(c, NewJob);
    const colour = colourOf(data.filament, data.colourName);
    if (!colour) throw new HttpError(400, "Pick a colour.", { colourName: "Pick a colour." });
    if (!fs.existsSync(dataPath(data.upload.path))) throw new HttpError(400, "The file has gone missing. Add it again.");
    const user = await viewer(c);
    const [job] = await db
      .insert(jobs)
      .values({
        userId: user.id,
        title: data.title,
        quantity: data.quantity,
        purpose: data.note,
        materialPref: data.filament,
        colourName: colour.name,
        colourHex: colour.hex,
        modelPath: data.upload.path,
        modelName: data.upload.name,
        modelBytes: data.upload.bytes,
        modelFormat: data.upload.format,
        size: data.size,
        estimateState: data.grams != null ? "done" : "pending",
        estimateGrams: data.grams,
      })
      .returning();
    if (data.grams == null) void weighJob(job!.id);
    announce("jobs");
    return c.json(await viewJob(job!), 201);
  })

  .get("/:id", async (c) => {
    const job = await findJob(idParam(c), await viewer(c));
    if (!job) throw notFound();
    return c.json(await viewJob(job));
  })

  /** An admin sets a job's status directly. This is a label: no printer starts or stops. */
  .patch("/:id/status", adminOnly, async (c) => {
    const id = idParam(c);
    const { status, remarks } = await body(c, NewStatus);
    const [job] = await db
      .update(jobs)
      .set({ status, ...(status === "rejected" ? { remarks, rejectedAt: new Date() } : { remarks: null, rejectedAt: null }) })
      .where(eq(jobs.id, id))
      .returning();
    if (!job) throw notFound();
    announce("jobs", "plates");
    return c.json(await viewJob(job));
  })

  /** The model as uploaded. */
  .get("/:id/model", async (c) => {
    const job = await findJob(idParam(c), await viewer(c));
    if (!job) throw notFound();
    const filename = job.modelName.replace(/[^\w.\- ]+/g, "_");
    return sendFile(dataPath(job.modelPath), {
      "content-type": "application/octet-stream",
      "content-disposition": `${c.req.query("download") != null ? "attachment" : "inline"}; filename="${filename}"`,
      "cache-control": "private, max-age=3600",
    });
  })

  /**
   * The model as the slicer reads it: binary STL in canonical triangle order,
   * which is what plates place and paint.
   */
  .get("/:id/mesh", async (c) => {
    const job = await findJob(idParam(c), await viewer(c));
    if (!job) throw notFound();
    try {
      const res = await canonicalMesh(job.modelPath);
      const length = res.headers.get("content-length");
      return new Response(res.body, {
        headers: { "content-type": "model/stl", "cache-control": "private, max-age=3600", ...(length ? { "content-length": length } : {}) },
      });
    } catch (error) {
      throw new HttpError(502, error instanceof SlicerError ? error.message : "Could not read the model.");
    }
  })

  .get("/:id/picture", async (c) => {
    const job = await findJob(idParam(c), await viewer(c));
    if (!job?.thumbPath) throw notFound();
    return sendFile(dataPath(job.thumbPath), { "content-type": "image/png", "cache-control": "private, max-age=31536000, immutable" });
  })

  .put("/:id/picture", async (c) => {
    const job = await findJob(idParam(c), await viewer(c));
    if (!job) throw notFound();
    const path = savePicture(`job-${job.id}`, new Uint8Array(await c.req.arrayBuffer()));
    await db.update(jobs).set({ thumbPath: path }).where(eq(jobs.id, job.id));
    if (job.thumbPath) removeStored(job.thumbPath);
    announce("jobs", "plates");
    return c.json({ ok: true });
  });

/** Weigh whatever was still waiting when the server last stopped. */
export async function resumeWeighing() {
  const rows = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(eq(jobs.estimateState, "pending"), notInArray(jobs.status, ["printed", "rejected"])));
  for (const { id } of rows) await weighJob(id);
}
