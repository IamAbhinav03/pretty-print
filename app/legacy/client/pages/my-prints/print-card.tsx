import { ButtonLink } from "@client/components/button";
import { Swatch } from "@client/components/doodles";
import { JobPicture } from "@client/components/job-picture";
import { PaperCard } from "@client/components/paper-card";
import { JobSticker } from "@client/components/status-sticker";
import { panelFor } from "@client/lib/panel";
import type { JobView } from "@shared/api";
import { copies, placeInLine } from "@shared/format";
import { STATUS_HINT } from "@shared/status";

/** One of my prints: how it looks, how it is doing, and what I asked for. */
export function PrintCard({ job, index }: { job: JobView; index: number }) {
  return (
    <PaperCard
      index={index}
      panel={panelFor(job.colourHex)}
      picture={<JobPicture job={job} className="absolute inset-0 size-full px-4 pb-4 pt-[56px]" />}
      sticker={<JobSticker status={job.status} />}
      className="flex flex-col items-start"
    >
      <div className="flex w-full items-start justify-between gap-4">
        <h2 className="min-w-0 break-words text-[1.2rem] @2xl:text-[1.6rem]">{job.title}</h2>
        {job.place && <p className="code flex-none pt-[0.2em] leading-tight text-pencil">{placeInLine(job.place)}</p>}
      </div>
      <p className="mt-1 text-pencil">{STATUS_HINT[job.status]}</p>
      <p className="mt-3 flex flex-wrap items-center gap-x-2 font-semibold">
        {job.colourName && <Swatch colour={job.colourHex} size={20} />}
        {[job.colourName, job.filament].filter(Boolean).join(" ")}
        <span className="font-normal text-pencil">{copies(job.quantity)}</span>
      </p>
      {job.status === "rejected" && <SentBack job={job} />}
    </PaperCard>
  );
}

/** Why it came back, and the way to try again. */
function SentBack({ job }: { job: JobView }) {
  return (
    <>
      <div className="mt-4 w-full rounded-[8px] bg-[#fff3cd] px-4 py-3">
        <p className="font-semibold">Note from the admin</p>
        <p className="whitespace-pre-wrap break-words">{job.remarks}</p>
      </div>
      <ButtonLink to="/" className="mt-4">
        Send a fixed one
      </ButtonLink>
    </>
  );
}
