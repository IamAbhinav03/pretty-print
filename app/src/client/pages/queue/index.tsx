import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { Dropdown } from "@client/components/dropdown";
import { Loopy } from "@client/components/loopy";
import { Mark, Page } from "@client/components/page";
import { Empty } from "@client/components/paper-card";
import { useNotes } from "@client/components/toast";
import { useJobStatus, useJobs } from "@client/lib/data";
import type { JobView } from "@shared/api";
import { OPEN_JOB_STATUSES, STATUS_LABEL, type JobStatus, type SettableJobStatus } from "@shared/status";

import { JobCard } from "./job-card";
import { JobDialog } from "./job-dialog";
import { PlateBar } from "./plate-bar";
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
  open: { title: "The queue is empty", line: "New prints land here by themselves." },
  done: { title: "Nothing is done yet", line: "Finished prints end up here." },
  back: { title: "Nothing was sent back", line: "Prints that need a fix end up here." },
  all: { title: "No prints at all", line: "New prints land here by themselves." },
};

/** What the line under the heading counts. */
const COUNTS: Array<[status: JobStatus, words: string]> = [
  ["in_review", "waiting"],
  ["slicing", "slicing"],
  ["approved", "ready"],
  ["printing", "printing"],
  ["failed", "failed"],
];
const summary = (jobs: JobView[]) =>
  COUNTS.map(([status, words]) => ({ words, count: jobs.filter((j) => j.status === status).length }))
    .filter(({ count }) => count > 0)
    .map(({ words, count }) => `${count} ${words}`)
    .join(", ") || "Nothing waiting";

export default function Queue() {
  const { data: jobs, error } = useJobs();
  const change = useJobStatus();
  const { say, oops } = useNotes();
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
        onSuccess: () => !SHOWS[view](status) && say(`${job.title} moved to ${STATUS_LABEL[status].toLowerCase()}.`),
      },
    );
  };

  return (
    <Page
      area="queue"
      title="Queue"
      heading={
        <>
          Print <Mark>queue</Mark>
        </>
      }
      // The space keeps the line's place while the list is on its way.
      lead={jobs ? summary(jobs) : "\u00a0"}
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
        <ul className="card-grid pb-16">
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
