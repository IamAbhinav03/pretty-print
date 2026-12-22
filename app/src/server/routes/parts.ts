import { eq } from "drizzle-orm";
import { Hono, type Context } from "hono";

import { db } from "@server/db";
import { jobParts, jobs, type JobPart } from "@server/db/schema";
import { announce } from "@server/events";
import { HttpError, notFound, sendFile, signedIn, uuidParam, viewer } from "@server/http";
import { SlicerError, canonicalMesh } from "@server/slicer";
import { dataPath, removeStored, savePicture } from "@server/storage";

/** A part, if this person may see it: one of their own jobs', or any for an admin. */
async function partFor(c: Context): Promise<JobPart> {
  const who = await viewer(c);
  const [row] = await db
    .select({ part: jobParts, ownerId: jobs.ownerId })
    .from(jobParts)
    .innerJoin(jobs, eq(jobs.id, jobParts.jobId))
    .where(eq(jobParts.id, uuidParam(c)))
    .limit(1);
  if (!row || (who.role !== "admin" && row.ownerId !== who.id)) throw notFound();
  return row.part;
}

export const partRoutes = new Hono()
  .use(signedIn)

  /** The model as uploaded. */
  .get("/:id/model", async (c) => {
    const part = await partFor(c);
    const filename = part.modelName.replace(/[^\w.\- ]+/g, "_");
    return sendFile(dataPath(part.modelPath), {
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
    const part = await partFor(c);
    try {
      const res = await canonicalMesh(part.modelPath);
      const length = res.headers.get("content-length");
      return new Response(res.body, {
        headers: { "content-type": "model/stl", "cache-control": "private, max-age=3600", ...(length ? { "content-length": length } : {}) },
      });
    } catch (error) {
      throw new HttpError(502, error instanceof SlicerError ? error.message : "Could not read the model.");
    }
  })

  .get("/:id/picture", async (c) => {
    const part = await partFor(c);
    if (!part.thumbPath) throw notFound();
    return sendFile(dataPath(part.thumbPath), { "content-type": "image/png", "cache-control": "private, max-age=31536000, immutable" });
  })

  /** A browser drew it (in the part's colour): keep it, so lists show pictures. */
  .put("/:id/picture", async (c) => {
    const part = await partFor(c);
    const path = savePicture(`part-${part.id}`, new Uint8Array(await c.req.arrayBuffer()));
    await db.update(jobParts).set({ thumbPath: path }).where(eq(jobParts.id, part.id));
    if (part.thumbPath) removeStored(part.thumbPath);
    announce("jobs", "plates");
    return c.json({ ok: true });
  });
