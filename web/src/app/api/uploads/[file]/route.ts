import fs from "node:fs";
import { Readable } from "node:stream";

import { dataPath, UPLOAD_DIR } from "@/lib/storage";

const NAME = /^[0-9a-f-]{36}\.(stl|3mf)$/;

/**
 * A freshly uploaded model, for the viewer before the request is sent.
 * Names are random UUIDs, so they cannot be guessed or walked.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!NAME.test(file)) return new Response("Not found", { status: 404 });
  const full = dataPath(`${UPLOAD_DIR}/${file}`);
  if (!fs.existsSync(full)) return new Response("Not found", { status: 404 });
  const { size } = fs.statSync(full);
  return new Response(Readable.toWeb(fs.createReadStream(full)) as ReadableStream, {
    headers: {
      "content-type": "application/octet-stream",
      "content-length": String(size),
      "cache-control": "private, max-age=3600",
    },
  });
}
