import { Suspense, lazy, type ReactNode } from "react";

import { ButtonLink } from "@client/components/button";
import { Dialog } from "@client/components/dialog";
import { Splat } from "@client/components/doodles";
import { Loopy } from "@client/components/loopy";
import type { JobView } from "@shared/api";
import { copies, formatGrams, formatSize, relativeTime } from "@shared/format";


const ModelDrawing = lazy(() => import("@client/components/model-drawing"));

/** A closer look at one job: the model to turn round, and everything it came with. */
export function JobDialog({ job, onClose }: { job: JobView | null; onClose: () => void }) {
  return (
    <Dialog wide open={job !== null} onClose={onClose} title={job?.title ?? ""}>
      {job && (
        <div className="grid gap-6 md:grid-cols-[1.2fr_1fr]">
          <Suspense fallback={<div className="grid h-[17rem] place-items-center md:h-[23rem]"><Loopy mood="chewing" size={110} /></div>}>
            <ModelDrawing url={`/api/jobs/${job.id}/model`} format={job.modelFormat} colour={job.colourHex ?? "#ffffff"} label={job.title} className="h-[17rem] md:h-[23rem]" />
          </Suspense>
          <div className="flex min-w-0 flex-col items-start gap-5">
            <dl className="m-0 grid w-full grid-cols-[auto_1fr] gap-x-5 gap-y-2.5">
              <Fact name="From">
                {job.owner.name}, {relativeTime(job.createdAt)}
              </Fact>
              <Fact name="Needs">
                {copies(job.quantity)}
                {job.filament && ` in ${job.filament}`}
              </Fact>
              {job.colourName && (
                <Fact name="Colour">
                  <span className="inline-flex items-center gap-1.5">
                    <Splat colour={job.colourHex} size={20} />
                    {job.colourName}
                  </span>
                </Fact>
              )}
              {job.size && <Fact name="Size">{formatSize(job.size)}</Fact>}
              {(job.grams != null || job.weighing) && <Fact name="Weight">{job.grams != null ? `About ${formatGrams(job.grams)} each` : "Weighing it"}</Fact>}
              {job.note && <Fact name="Note">{job.note}</Fact>}
              {job.status === "rejected" && job.remarks && <Fact name="Sent back">{job.remarks}</Fact>}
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
