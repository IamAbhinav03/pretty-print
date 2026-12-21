import { currentUser, getVisibleJob } from "@/lib/jobs";
import { SlicerError, canonicalMesh } from "@/lib/slicer";

/**
 * A job's model as the slicer reads it: binary STL in canonical triangle
 * order, for the plate viewer to orient and paint supports on. 3MF uploads
 * are flattened (components and transforms baked) on the way.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await getVisibleJob(Number(id), await currentUser());
  if (!job) return new Response("Not found", { status: 404 });
  try {
    const res = await canonicalMesh(job.modelPath);
    return new Response(res.body, {
      headers: {
        "content-type": "model/stl",
        ...(res.headers.get("content-length") ? { "content-length": res.headers.get("content-length")! } : {}),
        "cache-control": "private, max-age=3600",
      },
    });
  } catch (error) {
    const message = error instanceof SlicerError ? error.message : "Could not read the model.";
    return Response.json({ error: message }, { status: 502 });
  }
}
