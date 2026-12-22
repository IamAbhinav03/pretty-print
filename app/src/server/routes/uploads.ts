import fs from "node:fs";
import type { ReadableStream as WebReadableStream } from "node:stream/web";

import { Hono } from "hono";
import { z } from "zod";

import { HttpError, body, notFound, sendFile } from "@server/http";
import { SlicerError, estimate } from "@server/slicer";
import { UPLOAD_DIR, dataPath, saveUpload } from "@server/storage";
import type { Upload, Weighed } from "@shared/api";
import { FILAMENT_IDS, filamentById } from "@shared/filaments";

const NAME = /^[0-9a-f-]{36}\.(stl|3mf)$/;

const Weigh = z.object({
  path: z.string().regex(/^uploads\/[0-9a-f-]{36}\.(stl|3mf)$/),
  filament: z.enum(FILAMENT_IDS).optional(),
});

export const uploadRoutes = new Hono()
  /**
   * A model as the raw request body, streamed straight to disk so a 200 MB
   * file never sits in memory. The name comes in the x-file-name header.
   */
  .post("/", async (c) => {
    const rawName = c.req.header("x-file-name");
    if (!rawName || !c.req.raw.body) throw new HttpError(400, "No file arrived. Try again.");
    const name = decodeURIComponent(rawName).slice(0, 200);
    const saved = await saveUpload(c.req.raw.body as unknown as WebReadableStream<Uint8Array>, name);
    return c.json({ path: saved.relPath, name, bytes: saved.bytes, format: saved.format } satisfies Upload, 201);
  })

  /** How heavy one copy will be. No time in the answer: members are not told any. */
  .post("/weigh", async (c) => {
    const { path, filament } = await body(c, Weigh);
    if (!fs.existsSync(dataPath(path))) throw notFound();
    try {
      const result = await estimate(path, { filament: filamentById(filament)?.weighWith });
      return c.json({ grams: result.grams, size: result.objects[0]?.size ?? null } satisfies Weighed);
    } catch (error) {
      throw new HttpError(422, error instanceof SlicerError ? error.message : "Could not weigh it.");
    }
  })

  /** A fresh upload, to draw before it is sent. Names are random, so they cannot be guessed. */
  .get("/:file", (c) => {
    const file = c.req.param("file");
    if (!NAME.test(file)) throw notFound();
    return sendFile(dataPath(`${UPLOAD_DIR}/${file}`), {
      "content-type": "application/octet-stream",
      "cache-control": "private, max-age=3600",
    });
  });
