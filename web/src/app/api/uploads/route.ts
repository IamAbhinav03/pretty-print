import type { ReadableStream as WebReadableStream } from "node:stream/web";

import { saveUpload, UploadError } from "@/lib/storage";

/**
 * Receive a model as the raw request body (not multipart), streamed straight
 * to disk so a 200 MB file never sits in memory. The browser sends the
 * original name in `x-file-name` and tracks progress on its XHR.
 */
export async function POST(request: Request) {
  const rawName = request.headers.get("x-file-name");
  if (!rawName || !request.body) {
    return Response.json({ error: "Send the file as the request body with an x-file-name header." }, { status: 400 });
  }
  const name = decodeURIComponent(rawName).slice(0, 200);
  try {
    const saved = await saveUpload(request.body as unknown as WebReadableStream<Uint8Array>, name);
    return Response.json({ path: saved.relPath, bytes: saved.bytes, format: saved.format, name });
  } catch (error) {
    if (error instanceof UploadError) return Response.json({ error: error.message }, { status: error.status });
    console.error("[upload]", error);
    return Response.json({ error: "The upload failed. Try again." }, { status: 500 });
  }
}
