import fs from "node:fs";
import { Readable } from "node:stream";

import { getPlate, plateRef } from "@/lib/plates";
import { getRole } from "@/lib/role";
import { dataPath } from "@/lib/storage";

/** The sliced plate (3MF with G-code), for the admin to download. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if ((await getRole()) !== "admin") return new Response("Not found", { status: 404 });
  const { id } = await params;
  const plate = await getPlate(Number(id));
  if (!plate?.outputPath) return new Response("Not found", { status: 404 });
  const full = dataPath(plate.outputPath);
  if (!fs.existsSync(full)) return new Response("Not found", { status: 404 });
  const { size } = fs.statSync(full);
  const name = `${plateRef(plate.id)}-${plate.printer.name}.gcode.3mf`;
  return new Response(Readable.toWeb(fs.createReadStream(full)) as ReadableStream, {
    headers: {
      "content-type": "application/vnd.ms-package.3dmanufacturing-3dmodel+xml",
      "content-length": String(size),
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "private, no-store",
    },
  });
}
