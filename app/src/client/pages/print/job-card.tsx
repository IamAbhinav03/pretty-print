import { IdChip, JobBadge, Tag, WarnTag } from "@client/ui/badge";
import { ThumbStack, type Thumbable } from "@client/ui/part-thumb";
import { PixelIcon } from "@client/ui/pixel/icons";
import { PrintProgress } from "@client/ui/progress";
import { Card } from "@client/ui/surface";
import type { JobView } from "@shared/api";
import { placeInLine } from "@shared/format";
import { JOB_STATUS_HINT } from "@shared/progress";

import { asWaiting, copiesOf, isMoving, plural, rejectedFiles, thumbOf } from "./words";

/** One of your prints: pictures, code, name, status and where it stands. The whole card opens it. */
export function JobCard({ job, fresh, onOpen, draw }: { job: JobView; fresh?: boolean; onOpen: () => void; draw: (part: Thumbable) => void }) {
  const moving = isMoving(job);
  const out = rejectedFiles(job);
  const why = job.parts.find((p) => p.rejected)?.rejected?.reason;
  return (
    <Card as="li" hover className={`relative flex gap-4 p-4 ${fresh ? "[--px-b:2px] [--px-c:var(--color-flame)]" : ""}`}>
      <ThumbStack parts={job.parts.map(thumbOf)} size={52} draw={draw} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <h3 className="m-0 min-w-0 text-[1rem] font-semibold leading-snug">
            <button
              type="button"
              onClick={onOpen}
              className="text-left outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:outline-[3px] focus-visible:after:outline-offset-2 focus-visible:after:outline-link focus-visible:after:[outline-style:solid]"
            >
              {job.title}
            </button>
          </h3>
          <span className="flex flex-none items-center gap-1.5">
            {fresh && <Tag tone="flame">New</Tag>}
            <JobBadge status={job.status} size="s" />
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.84rem] text-quiet">
          <IdChip code={job.code} className="relative z-[1]" />
          <span>
            {job.parts.length > 1 ? `${plural(job.parts.length, "part")}, ` : ""}
            {plural(copiesOf(job), "copy", "copies")}
          </span>
          {out > 0 && <WarnTag>{out === 1 ? "1 file rejected" : `${out} files rejected`}</WarnTag>}
        </div>

        {job.status === "rejected" ? (
          <p className="m-0 flex items-start gap-1.5 text-[0.88rem] text-fail-deep">
            <PixelIcon name="warning" size={12} className="mt-[4px] flex-none" />
            <span className="line-clamp-2">
              <span className="font-semibold">Not printing:</span> {why || JOB_STATUS_HINT.rejected}
            </span>
          </p>
        ) : job.status === "sent_back" ? (
          <p className="m-0 flex items-start gap-1.5 text-[0.88rem] text-back-deep">
            <PixelIcon name="warning" size={12} className="mt-[4px] flex-none" />
            <span className="line-clamp-2">
              <span className="font-semibold">Needs a fix:</span> {job.remarks || JOB_STATUS_HINT.sent_back}
            </span>
          </p>
        ) : job.place != null || moving ? (
          <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-2">
            {job.place != null && (
              <span className="inline-flex items-center gap-1.5 text-[0.9rem] font-semibold text-text">
                <PixelIcon name="queue" size={12} className="text-quiet" />
                {placeInLine(job.place)}
              </span>
            )}
            {moving && <PrintProgress counts={asWaiting(job.counts)} className="max-w-[16rem] flex-1" />}
          </div>
        ) : (
          <p className="m-0 flex items-center gap-1.5 text-[0.88rem] text-quiet">
            {job.status === "done" && <PixelIcon name="check" size={12} className="text-done-deep" />}
            {JOB_STATUS_HINT[job.status]}
          </p>
        )}
      </div>
    </Card>
  );
}
