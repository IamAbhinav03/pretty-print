import { ButtonLink } from "@client/components/button";
import { Loopy } from "@client/components/loopy";
import { Mark, Page } from "@client/components/page";
import { Empty } from "@client/components/paper-card";
import { useJobs } from "@client/lib/data";
import type { JobView } from "@shared/api";
import type { JobStatus } from "@shared/status";

import { PrintCard } from "./print-card";

/** What the line under the heading counts, most pressing first. */
const COUNTS: Array<[words: string, statuses: JobStatus[]]> = [
  ["to fix", ["rejected"]],
  ["printing", ["printing"]],
  ["getting ready", ["slicing", "approved"]],
  ["in line", ["in_review"]],
  ["failed", ["failed"]],
  ["done", ["printed"]],
];

const summary = (jobs: JobView[]) =>
  COUNTS.map(([words, statuses]) => ({ words, count: jobs.filter((j) => statuses.includes(j.status)).length }))
    .filter(({ count }) => count > 0)
    .map(({ words, count }) => `${count} ${words}`)
    .join(", ");

export default function MyPrints() {
  const { data: jobs, error } = useJobs();
  const none = jobs?.length === 0;
  const heading = (
    <>
      My <Mark>prints</Mark>
    </>
  );
  return (
    // The space keeps the line's place while the list is on its way.
    <Page area="member" title="My prints" heading={none || (error && !jobs) ? undefined : heading} lead={jobs ? summary(jobs) : "\u00a0"}>
      {error && !jobs ? (
        <Empty picture={<Loopy mood="sad" size={160} />} title="Could not get your prints">
          <p>{error.message}</p>
        </Empty>
      ) : none ? (
        <Empty picture={<Loopy mood="napping" size={180} />} title="Nothing printed yet">
          <p>Got a 3D model? Send it in and follow it from here.</p>
          <ButtonLink to="/" kind="main" size="l">
            Print something
          </ButtonLink>
        </Empty>
      ) : (
        <PrintList jobs={jobs ?? []} />
      )}
    </Page>
  );
}

/**
 * Two across. One that was sent back takes a whole row, to have room for the
 * note; later cards move up to fill any gap that leaves.
 */
function PrintList({ jobs }: { jobs: JobView[] }) {
  const halves = jobs.filter((j) => j.status !== "rejected");
  const alone = halves.length % 2 === 1 ? halves.at(-1) : undefined;
  return (
    <ul className="card-grid two grid-flow-row-dense">
      {jobs.map((job, i) => (
        <li key={job.id} className={job.status === "rejected" || job === alone ? "col-span-full" : "col-auto"}>
          <PrintCard job={job} index={i} />
        </li>
      ))}
    </ul>
  );
}
