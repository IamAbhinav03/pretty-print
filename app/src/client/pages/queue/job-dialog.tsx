import { Suspense, lazy, type ReactNode } from "react";

import { ButtonLink } from "@client/components/button";
import { Dialog } from "@client/components/dialog";
import { Splat } from "@client/components/doodles";
import { Loopy } from "@client/components/loopy";
import { Sketch } from "@client/components/sketch";
import { panelFor } from "@client/lib/panel";
import type { JobView } from "@shared/api";
import { formatGrams, formatSize, relativeTime } from "@shared/format";

const ModelDrawing = lazy(() => import("@client/components/model-drawing"));

/** A closer look at one job: the model to turn round, and everything it came with. */
export function JobDialog({ job, onClose }: { job: JobView | null; onClose: () => void }) {
  return (
    <Dialog wide open={job !== null} onClose={onClose} title={job?.title ?? ""}>
      {job && (
        <div className="grid gap-8 md:grid-cols-[1.25fr_1fr]">
          <Sketch seed={job.id} fill={panelFor(job.colourHex)} shadow={5} className="h-[17rem] p-2 md:h-[25rem]">
            <Suspense fallback={<div className="grid size-full place-items-center"><Loopy mood="chewing" size={110} /></div>}>
              <ModelDrawing url={`/api/jobs/${job.id}/model`} format={job.modelFormat} colour={job.colourHex ?? "#ffffff"} label={job.title} className="size-full" />
            </Suspense>
          </Sketch>
          <div className="flex min-w-0 flex-col items-start gap-6">
            <p className="flex items-center gap-4 text-[1.25rem] font-extrabold leading-tight">
              <span className="shout text-[2.9rem]" aria-label={`${job.quantity} needed`}>
                ×{job.quantity}
              </span>
              <span className="inline-flex items-center gap-2">
                {job.colourName && <Splat colour={job.colourHex} size={26} />}
                {[job.colourName, job.filament].filter(Boolean).join(" ")}
              </span>
            </p>
            <dl className="m-0 grid w-full grid-cols-[auto_1fr] gap-x-5 gap-y-2.5">
              <Fact name="From">
                {job.owner.name}, {relativeTime(job.createdAt)}
              </Fact>
              {job.size && (
                <Fact name="Size">
                  <span className="code">{formatSize(job.size)}</span>
                </Fact>
              )}
              {(job.grams != null || job.weighing) && <Fact name="Weight">{job.grams != null ? `About ${formatGrams(job.grams)} each` : "Weighing it"}</Fact>}
              {job.note && <Fact name="Note">{job.note}</Fact>}
              {job.status === "rejected" && job.remarks && <Fact name="Sent back">{job.remarks}</Fact>}
              <Fact name="Number">
                <span className="code">{job.ref}</span>
              </Fact>
            </dl>
            <ButtonLink href={`/api/jobs/${job.id}/model?download`} download={job.modelName} icon="download">
              Download the model
            </ButtonLink>
          </div>
        </div>
      )}
    </Dialog>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <>
    <dt className="font-bold">{name}</dt>
    <dd className="m-0 min-w-0 whitespace-pre-wrap break-words">{children}</dd>
  </>
);
