import fs from "node:fs";

import { z } from "zod";

import { materialById } from "@/lib/materials";
import { estimate, SlicerError } from "@/lib/slicer";
import { dataPath } from "@/lib/storage";

const Body = z.object({
  path: z.string().regex(/^uploads\/[0-9a-f-]{36}\.(stl|3mf)$/),
  material: z.string().optional(),
});

/**
 * The quick estimate a member sees after uploading: one copy, sliced on the
 * P2S with the preset for the material they picked.
 */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  if (!fs.existsSync(dataPath(parsed.data.path))) {
    return Response.json({ error: "That upload is gone — add the file again." }, { status: 404 });
  }
  try {
    const result = await estimate(parsed.data.path, {
      filament: materialById(parsed.data.material).estimatePreset,
    });
    return Response.json({
      grams: result.grams,
      seconds: result.seconds,
      size: result.objects[0]?.size ?? null,
      supportUsed: result.supportUsed,
      presets: result.presets,
    });
  } catch (error) {
    const message = error instanceof SlicerError ? error.message : "The estimate failed.";
    const detail = error instanceof SlicerError ? error.detail : undefined;
    return Response.json({ error: message, detail }, { status: 422 });
  }
}
