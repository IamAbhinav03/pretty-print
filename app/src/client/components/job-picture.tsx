import { useEffect } from "react";

import { saveJobPicture } from "@client/lib/data";
import type { JobView } from "@shared/api";

import { Doodle } from "./doodles";

type Pictured = Pick<JobView, "id" | "title" | "pictureUrl"> & Partial<Pick<JobView, "modelFormat" | "colourHex" | "size">>;

const asked = new Set<number>();
let line: Promise<unknown> = Promise.resolve();

/** Draw a job that has no picture yet (sent before there were any) and keep it. One at a time. */
function drawMissing(job: Pictured) {
  if (job.pictureUrl || !job.modelFormat || asked.has(job.id)) return;
  asked.add(job.id);
  const { id, modelFormat, colourHex } = job;
  line = line
    .then(async () => {
      const [{ loadModel }, { drawModel }] = await Promise.all([import("@shared/geometry/load"), import("@client/three/picture")]);
      const model = await loadModel(`/api/jobs/${id}/model`, modelFormat);
      await saveJobPicture(id, await drawModel(model, colourHex ?? "#ffffff"));
    })
    .catch((error) => console.warn(`Could not draw job ${id}:`, error));
}

/** A job's drawing. Give it a size with `className`. */
export function JobPicture({ job, className = "" }: { job: Pictured; className?: string }) {
  useEffect(() => drawMissing(job), [job]);
  return job.pictureUrl ? (
    <img src={job.pictureUrl} alt={`Drawing of ${job.title}`} draggable={false} className={`object-contain ${className}`} />
  ) : (
    <span className={`grid place-items-center text-pencil ${className}`}>
      <Doodle name="cube" size={44} weight={1.8} />
    </span>
  );
}
