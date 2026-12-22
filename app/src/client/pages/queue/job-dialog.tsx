import { Suspense, lazy, type ReactNode } from "react";

import { ButtonLink } from "@client/components/button";
import { Dialog } from "@client/components/dialog";
import { Swatch } from "@client/components/doodles";
import { Otto } from "@client/components/otto";
import { Sheet } from "@client/components/sheet";
import { panelFor } from "@client/lib/panel";
import type { JobView } from "@shared/api";
import { formatGrams, formatSize, relativeTime } from "@shared/format";

const ModelDrawing = lazy(() => import("@client/components/model-drawing"));

/** A closer look at one job: the model to turn round, and everything it came with. */
export function JobDialog({ job, onClose }: { job: JobView | null; onClose: () => void }) {
  return (
    <Dialog wide open={job !== null} onClose={onClose} title={job?.title ?? ""}>
      {job && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Sheet fill={panelFor(job.colourHex)} className="squared h-[17rem] p-2 md:h-[24rem]">
            <Suspense fallback={<div className="grid size-full place-items-center"><Otto mood="chewing" size={110} /></div>}>
              <ModelDrawing url={`/api/jobs/${job.id}/model`} format={job.modelFormat} colour={job.colourHex ?? "#ffffff"} label={job.title} className="size-full" />
            </Suspense>
          </Sheet>
          <div className="flex min-w-0 flex-col items-start gap-6">
            <p className="flex items-center gap-4 text-[1.15rem] font-bold leading-tight">
              <span className="count text-[2rem]" aria-label={`${job.quantity} needed`}>
                ×{job.quantity}
              </span>
              <span className="inline-flex items-center gap-2">
                {job.colourName && <Swatch colour={job.colourHex} size={22} />}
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
    <dt className="text-pencil">{name}</dt>
    <dd className="m-0 min-w-0 whitespace-pre-wrap break-words">{children}</dd>
  </>
);
