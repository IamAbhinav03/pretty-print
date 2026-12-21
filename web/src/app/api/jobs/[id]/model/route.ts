import fs from "node:fs";
import { Readable } from "node:stream";

import { currentUser, getVisibleJob } from "@/lib/jobs";
import { dataPath } from "@/lib/storage";

/** A job's model file — for its owner, or for the admin. 404 otherwise. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await getVisibleJob(Number(id), await currentUser());
  if (!job) return new Response("Not found", { status: 404 });
  const full = dataPath(job.modelPath);
  if (!fs.existsSync(full)) return new Response("Not found", { status: 404 });
  const { size } = fs.statSync(full);
  const download = new URL(request.url).searchParams.has("download");
  const filename = job.modelName.replace(/[^\w.\- ]+/g, "_");
  return new Response(Readable.toWeb(fs.createReadStream(full)) as ReadableStream, {
    headers: {
      "content-type": "application/octet-stream",
      "content-length": String(size),
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "cache-control": "private, max-age=3600",
    },
  });
}
