import { ButtonLink } from "@client/components/button";
import { Splat } from "@client/components/doodles";
import { JobPicture } from "@client/components/job-picture";
import { PaperCard } from "@client/components/paper-card";
import { Sketch } from "@client/components/sketch";
import { JobSticker } from "@client/components/status-sticker";
import { panelFor } from "@client/lib/panel";
import type { JobView } from "@shared/api";
import { copies, placeInLine } from "@shared/format";
import { STATUS_HINT } from "@shared/status";

/** One of my prints: how it looks, how it is doing, and what I asked for. */
export function PrintCard({ job, index }: { job: JobView; index: number }) {
  return (
    <PaperCard
      seed={`print ${job.id}`}
      index={index}
      panel={panelFor(job.colourHex)}
      picture={<JobPicture job={job} className="absolute inset-0 size-full p-4" />}
      sticker={<JobSticker status={job.status} seed={job.id} />}
      className="flex flex-col items-start @2xl:justify-center"
    >
      <div className="flex w-full items-start justify-between gap-5">
        <div className="min-w-0">
          <h2 className="break-words text-[1.75rem] @2xl:text-[2.1rem]">{job.title}</h2>
          <p className="mt-2 font-bold">{STATUS_HINT[job.status]}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-pencil">
            {copies(job.quantity)}
            {job.filament && ` in ${job.filament}`}
            {job.colourName && (
              <span className="inline-flex items-center gap-1.5">
                <Splat colour={job.colourHex} size={20} />
                {job.colourName}
              </span>
            )}
          </p>
        </div>
        {job.place && <Place place={job.place} />}
      </div>
      {job.status === "rejected" && <SentBack job={job} />}
    </PaperCard>
  );
}

/** Its place in line, shouted: "2nd", with "in line" under it. */
function Place({ place }: { place: number }) {
  const [spot, ...rest] = placeInLine(place).split(" ");
  return (
    <p className="shout flex-none text-right text-[2.9rem] @2xl:text-[4.6rem]">
      {spot}
      <span className="mt-1 block text-[1.15rem] @2xl:text-[1.6rem]"> {rest.join(" ")}</span>
    </p>
  );
}

/** Why it came back, pinned to the card, and the way to try again. */
function SentBack({ job }: { job: JobView }) {
  return (
    <>
      <Sketch seed={job.id} radius={8} shadow={4} fill="#fff0bd" className="mt-7 w-full max-w-[32rem] -rotate-1 px-5 pb-4 pt-5">
        <span aria-hidden className="absolute -top-[11px] left-1/2 size-[21px] rounded-full border-[2.5px] border-ink bg-pink" />
        <p className="font-bold">Note from the admin</p>
        <p className="whitespace-pre-wrap break-words">{job.remarks}</p>
      </Sketch>
      <ButtonLink to="/" className="mt-6">
        Send a fixed one
      </ButtonLink>
    </>
  );
}
