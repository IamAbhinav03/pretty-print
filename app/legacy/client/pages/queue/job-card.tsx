import { Link } from "react-router";

import { Swatch } from "@client/components/doodles";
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
      index={index}
      picked={ticked && waiting}
      panel={panelFor(job.colourHex)}
      picture={
        <>
          {/* The title is the button to tab to; the picture is just a bigger one to press. */}
          <button type="button" tabIndex={-1} aria-hidden onClick={onOpen} className="absolute inset-0 border-0 bg-transparent p-0">
            <JobPicture job={job} className="absolute inset-0 size-full px-4 pb-4 pt-[56px]" />
          </button>
          {waiting && <PlateTick title={job.title} checked={ticked} onChange={onTick} />}
        </>
      }
      sticker={<JobSticker status={job.status} onChange={onStatus} />}
      className="flex flex-col"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 className="min-w-0 text-[1.2rem] @2xl:text-[1.6rem]">
          <button type="button" onClick={onOpen} aria-label={`Open ${job.title}`} className="-my-1 max-w-full break-words border-0 bg-transparent px-0 py-1 text-left font-bold leading-[1.2] decoration-2 underline-offset-4 hover:underline">
            {/* Long names are whole in the dialog. */}
            <span className="line-clamp-2">{job.title}</span>
          </button>
        </h2>
        <p className="count flex-none pt-[0.1em] text-[1.35rem] @2xl:text-[1.8rem]" aria-label={`${job.quantity} needed`}>
          ×{job.quantity}
        </p>
      </div>
      {(job.colourName || job.filament) && (
        <p className="mt-2 flex items-center gap-2 font-semibold">
          {job.colourName && <Swatch colour={job.colourHex} size={20} />}
          {[job.colourName, job.filament].filter(Boolean).join(" ")}
        </p>
      )}
      <Plated job={job} />
      <p className="mt-auto flex items-baseline justify-between gap-4 pt-3 text-pencil">
        <span className="min-w-0 break-words">For {job.owner.name}</span>
        <span className="code flex-none">{job.ref}</span>
      </p>
    </PaperCard>
  );
}

/** Sits on the picture's corner, with room for a thumb round it. */
const PlateTick = ({ title, checked, onChange }: { title: string; checked: boolean; onChange: () => void }) => (
  <label className="absolute right-1 top-1 grid size-[56px] cursor-pointer place-items-center rounded-[14px] has-[:focus-visible]:outline-3 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-blue">
    <input type="checkbox" className="sr-only" checked={checked} onChange={onChange} aria-label={`Pick ${title} for a plate`} />
    <Tick checked={checked} size={26} />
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
          <Link to={`/plates/${p.id}`} className="code -mx-1.5 -my-2.5 inline-block px-1.5 py-2.5 text-ink underline underline-offset-4">
            {p.ref}
          </Link>
        </span>
      ))}
    </p>
  );
}
