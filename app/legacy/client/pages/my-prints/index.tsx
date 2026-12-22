import { ButtonLink } from "@client/components/button";
import { Otto } from "@client/components/otto";
import { Page } from "@client/components/page";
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
  return (
    // The space keeps the line's place while the list is on its way.
    <Page title="My prints" heading={none || (error && !jobs) ? undefined : "My prints"} lead={jobs ? summary(jobs) : "\u00a0"}>
      {error && !jobs ? (
        <Empty picture={<Otto mood="sad" size={160} />} title="Could not get your prints">
          <p>{error.message}</p>
        </Empty>
      ) : none ? (
        <Empty picture={<Otto mood="napping" size={180} />} title="Nothing printed yet">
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

function PrintList({ jobs }: { jobs: JobView[] }) {
  return (
    <ul className="card-grid items-start">
      {jobs.map((job, i) => (
        <li key={job.id} className="min-w-0">
          <PrintCard job={job} index={i} />
        </li>
      ))}
    </ul>
  );
}
