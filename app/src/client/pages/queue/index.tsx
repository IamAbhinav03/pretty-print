import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Link } from "react-router";

import { ButtonLink } from "@client/components/button";
import { Splat } from "@client/components/doodles";
import { Dropdown } from "@client/components/dropdown";
import { Tick } from "@client/components/fields";
import { JobPicture } from "@client/components/job-picture";
import { Loopy } from "@client/components/loopy";
import { Page } from "@client/components/page";
import { Empty, PaperCard } from "@client/components/paper-card";
import { Sketch } from "@client/components/sketch";
import { JobSticker } from "@client/components/status-sticker";
import { useLoopy } from "@client/components/toast";
import { useJobStatus, useJobs } from "@client/lib/data";
import type { JobView } from "@shared/api";
import { copies } from "@shared/format";
import { OPEN_JOB_STATUSES, STATUS_LABEL, type JobStatus, type SettableJobStatus } from "@shared/status";

import { JobDialog } from "./job-dialog";
import { SendBackDialog } from "./send-back-dialog";

type View = "open" | "done" | "back" | "all";
const VIEWS: Array<{ value: View; label: string }> = [
  { value: "open", label: "Not finished" },
  { value: "done", label: "Done" },
  { value: "back", label: "Sent back" },
  { value: "all", label: "Everything" },
];
const SHOWS: Record<View, (status: JobStatus) => boolean> = {
  open: (s) => (OPEN_JOB_STATUSES as readonly JobStatus[]).includes(s),
  done: (s) => s === "printed",
  back: (s) => s === "rejected",
  all: () => true,
};
/** Waiting ones first, in the order they came; then along the way to done. */
const ORDER: JobStatus[] = ["in_review", "slicing", "approved", "printing", "failed", "rejected", "printed"];

const EMPTY: Record<View, { title: string; line: string }> = {
  open: { title: "The queue is empty", line: "New prints land here by themselves. Enjoy the nap." },
  done: { title: "Nothing is done yet", line: "Finished prints end up here." },
  back: { title: "Nothing was sent back", line: "Prints that need a fix end up here." },
  all: { title: "No prints at all", line: "New prints land here by themselves." },
};

export default function Queue() {
  const { data: jobs, error } = useJobs();
  const change = useJobStatus();
  const { say, oops } = useLoopy();
  const [view, setView] = useState<View>("open");
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set());
  const [openId, setOpenId] = useState<number | null>(null);
  const [backId, setBackId] = useState<number | null>(null);

  const shown = (jobs ?? []).filter((j) => SHOWS[view](j.status)).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  // Someone else may have moved a ticked job on: only waiting ones count.
  const picked = (jobs ?? []).filter((j) => j.status === "in_review" && ticked.has(j.id));

  const tick = (id: number) =>
    setTicked((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const setStatus = (job: JobView, status: SettableJobStatus) => {
    if (status === "rejected") return setBackId(job.id);
    change.mutate(
      { id: job.id, status },
      {
        onError: oops,
        // It is about to leave the page: say where it went.
        onSuccess: () => !SHOWS[view](status) && say(`${job.title} moved to ${STATUS_LABEL[status].toLowerCase()}.`, "happy"),
      },
    );
  };

  return (
    <Page
      area="sun"
      title="Queue"
      heading="Queue"
      actions={<Dropdown label="Which prints to show" hideLabel options={VIEWS} value={view} onChange={setView} className="!w-[13rem]" />}
    >
      {error && !jobs ? (
        <Empty picture={<Loopy mood="sad" size={160} />} title="Could not get the queue">
          <p>{error.message}</p>
        </Empty>
      ) : jobs && shown.length === 0 ? (
        <Empty picture={<Loopy mood={view === "open" ? "napping" : "happy"} size={190} />} title={EMPTY[view].title}>
          <p>{EMPTY[view].line}</p>
        </Empty>
      ) : (
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,17.5rem),1fr))] gap-6 p-0 pb-16">
          <AnimatePresence>
            {shown.map((job, i) => (
              <motion.li key={job.id} layout="position" exit={{ opacity: 0, scale: 0.85, rotate: 6, transition: { duration: 0.18 } }} className="min-w-0">
                <JobCard job={job} index={i} ticked={ticked.has(job.id)} onTick={() => tick(job.id)} onOpen={() => setOpenId(job.id)} onStatus={(s) => setStatus(job, s)} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <AnimatePresence>{picked.length > 0 && <PlateBar jobs={picked} />}</AnimatePresence>

      <JobDialog job={jobs?.find((j) => j.id === openId) ?? null} onClose={() => setOpenId(null)} />
      <SendBackDialog job={jobs?.find((j) => j.id === backId) ?? null} onClose={() => setBackId(null)} />
    </Page>
  );
}

function JobCard({ job, index, ticked, onTick, onOpen, onStatus }: { job: JobView; index: number; ticked: boolean; onTick: () => void; onOpen: () => void; onStatus: (status: SettableJobStatus) => void }) {
  const waiting = job.status === "in_review";
  return (
    <PaperCard seed={`job ${job.id}`} index={index} fill={ticked && waiting ? "#c8f7dd" : undefined} className="relative flex h-full flex-col gap-3 p-5">
      <button type="button" onClick={onOpen} className="press block w-full border-0 bg-transparent p-0 text-left" aria-label={`Open ${job.title}`}>
        <JobPicture job={job} className="mx-auto h-[150px] w-full" />
        <span className="mt-2 block break-words px-1 text-[1.35rem] font-extrabold leading-tight">
          {job.title}
        </span>
      </button>

      {/* The tick sits on the drawing's corner, with room for a thumb round it. */}
      {waiting && (
        <label className="absolute right-2 top-2 grid size-[52px] cursor-pointer place-items-center rounded-[14px] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-dashed">
          <input type="checkbox" className="sr-only" checked={ticked} onChange={onTick} aria-label={`Pick ${job.title} for a plate`} />
          <Tick checked={ticked} size={32} />
        </label>
      )}

      <div className="px-1">
        <p className="flex flex-wrap items-center gap-x-2">
          {copies(job.quantity)}
          {job.filament && ` in ${job.filament}`}
          {job.colourName && (
            <span className="inline-flex items-center gap-1.5">
              <Splat colour={job.colourHex} size={20} />
              {job.colourName}
            </span>
          )}
        </p>
        <p className="text-pencil">For {job.owner.name}</p>
        <Plated job={job} />
      </div>
      <div className="mt-auto pt-1">
        <JobSticker status={job.status} seed={job.id} onChange={onStatus} />
      </div>
    </PaperCard>
  );
}

/** Which plates it is on, and how many copies are still to do. */
function Plated({ job }: { job: JobView }) {
  const on = job.plates.filter((p) => p.status !== "failed" && p.status !== "cancelled");
  if (on.length === 0) return null;
  return (
    <p className="text-pencil">
      {job.plated < job.quantity ? `${job.plated} of ${job.quantity} plated, on ` : "On plate "}
      {on.map((p, i) => (
        <span key={p.id}>
          {i > 0 && ", "}
          <Link to={`/plates/${p.id}`} className="font-bold text-ink underline decoration-2 underline-offset-4">
            {p.ref}
          </Link>
        </span>
      ))}
    </p>
  );
}

const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** Slides up once something is ticked. */
function PlateBar({ jobs }: { jobs: JobView[] }) {
  const filaments = [...new Set(jobs.map((j) => j.filament).filter((f) => f != null))];
  const colours = [...new Set(jobs.map((j) => j.colourName).filter((c) => c != null))];
  const mixed = filaments.length > 1 ? `They want ${list(filaments)}. A plate prints in one filament.` : colours.length > 1 ? `They want ${list(colours)}. A plate prints in one colour.` : null;
  return (
    <motion.div initial={{ y: 140 }} animate={{ y: 0 }} exit={{ y: 160 }} transition={{ type: "spring", stiffness: 340, damping: 26 }} className="fixed inset-x-0 bottom-5 z-30 flex justify-center px-4">
      <Sketch seed="plate bar" radius={26} lineWidth={3.6} boil="never" className="flex max-w-full flex-wrap items-center justify-center gap-x-5 gap-y-2 px-5 py-3.5">
        {mixed && <p className="max-w-[19rem] text-center font-bold leading-snug">{mixed}</p>}
        <ButtonLink to={`/plates/new?jobs=${jobs.map((j) => j.id).join(",")}`} kind="main" size="l" icon="tray">
          {`Put ${jobs.length} on a plate`}
        </ButtonLink>
      </Sketch>
    </motion.div>
  );
}
