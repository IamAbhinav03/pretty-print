import { Link } from "react-router";

import { Splat } from "@client/components/doodles";
import { Tick } from "@client/components/fields";
import { JobPicture } from "@client/components/job-picture";
import { PaperCard } from "@client/components/paper-card";
import { JobSticker } from "@client/components/status-sticker";
import { panelFor } from "@client/lib/panel";
import type { JobView } from "@shared/api";
import type { SettableJobStatus } from "@shared/status";

type CardProps = {
  job: JobView;
  index: number;
  ticked: boolean;
  onTick: () => void;
  onOpen: () => void;
  onStatus: (status: SettableJobStatus) => void;
};

export function JobCard({ job, index, ticked, onTick, onOpen, onStatus }: CardProps) {
  const waiting = job.status === "in_review";
  return (
    <PaperCard
      seed={`job ${job.id}`}
      index={index}
      picked={ticked && waiting}
      panel={panelFor(job.colourHex)}
      picture={
        <>
          {/* The title is the button to tab to; the picture is just a bigger one to press. */}
          <button type="button" tabIndex={-1} aria-hidden onClick={onOpen} className="absolute inset-0 border-0 bg-transparent p-0">
            <JobPicture job={job} className="absolute inset-0 size-full p-4" />
          </button>
          {waiting && <PlateTick title={job.title} checked={ticked} onChange={onTick} />}
        </>
      }
      sticker={<JobSticker status={job.status} seed={job.id} onChange={onStatus} />}
      className="flex flex-col @2xl:justify-center"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 className="min-w-0 text-[1.55rem] @2xl:text-[2.1rem]">
          <button type="button" onClick={onOpen} aria-label={`Open ${job.title}`} className="max-w-full break-words border-0 bg-transparent p-0 text-left font-extrabold leading-[1.1] decoration-pink decoration-[3px] underline-offset-[5px] hover:underline">
            {/* Long names are whole in the dialog. */}
            <span className="line-clamp-2">{job.title}</span>
          </button>
        </h2>
        <p className="shout flex-none text-[2.2rem] @2xl:text-[4.2rem]" aria-label={`${job.quantity} needed`}>
          ×{job.quantity}
        </p>
      </div>
      {(job.colourName || job.filament) && (
        <p className="mt-2 flex items-center gap-2 font-bold">
          {job.colourName && <Splat colour={job.colourHex} size={22} />}
          {[job.colourName, job.filament].filter(Boolean).join(" ")}
        </p>
      )}
      <Plated job={job} />
      <p className="mt-auto flex items-baseline justify-between gap-4 pt-1 @2xl:mt-0 text-pencil">
        <span className="min-w-0 break-words">For {job.owner.name}</span>
        <span className="code flex-none">{job.ref}</span>
      </p>
    </PaperCard>
  );
}

/** Sits on the picture's corner, with room for a thumb round it. */
const PlateTick = ({ title, checked, onChange }: { title: string; checked: boolean; onChange: () => void }) => (
  <label className="absolute right-1 top-1 grid size-[64px] cursor-pointer place-items-center rounded-[14px] has-[:focus-visible]:outline-3 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-blue">
    <input type="checkbox" className="sr-only" checked={checked} onChange={onChange} aria-label={`Pick ${title} for a plate`} />
    <Tick checked={checked} size={34} />
  </label>
);

/** Which plates it is on, and how many copies are still to do. */
function Plated({ job }: { job: JobView }) {
  const on = job.plates.filter((p) => p.status !== "failed" && p.status !== "cancelled");
  if (on.length === 0) return null;
  return (
    <p className="mt-1">
      {job.plated < job.quantity ? `${job.plated} of ${job.quantity} plated, on ` : "On plate "}
      {on.map((p, i) => (
        <span key={p.id}>
          {i > 0 && ", "}
          <Link to={`/plates/${p.id}`} className="code -mx-1.5 -my-2.5 inline-block px-1.5 py-2.5 text-ink underline decoration-2 underline-offset-4">
            {p.ref}
          </Link>
        </span>
      ))}
    </p>
  );
}
