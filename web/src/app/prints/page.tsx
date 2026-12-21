import type { Metadata } from "next";
import Link from "next/link";

import { JobTicket } from "@/components/job-ticket";
import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";
import { EmptyState, Stat, buttonClass } from "@/components/ui";
import { currentUser, listJobsFor } from "@/lib/jobs";
import type { JobStatus } from "@/lib/status";

export const metadata: Metadata = { title: "My prints" };

const ACTIVE: JobStatus[] = ["in_review", "approved", "slicing", "printing"];

export default function MyPrintsPage() {
  return (
    <Page>
      <PageHeader
        kicker="Your tickets"
        title="My prints"
        lead="Everything you have sent, wherever it is: in review, printing, printed — or sent back with the admin's remarks."
        actions={
          <Link href="/new" className={buttonClass({ size: "lg" })}>
            New print
          </Link>
        }
      />
      <RoleGate role="user">
        <MyPrints />
      </RoleGate>
    </Page>
  );
}

async function MyPrints() {
  const user = await currentUser();
  const jobs = await listJobsFor(user.id);

  if (jobs.length === 0) {
    return (
      <EmptyState
        title="Nothing sent yet"
        action={
          <Link href="/new" className={buttonClass({ variant: "ghost" })}>
            Send your first model
          </Link>
        }
      >
        When you send a model it shows up here as a ticket you can follow.
      </EmptyState>
    );
  }

  const active = jobs.filter((j) => ACTIVE.includes(j.status));
  const finished = jobs.filter((j) => !ACTIVE.includes(j.status));
  const count = (s: JobStatus) => jobs.filter((j) => j.status === s).length;

  return (
    <div className="flex flex-col gap-[34px]">
      <div className="grid grid-cols-2 gap-[14px] md:grid-cols-4">
        <Stat label="In review" value={count("in_review")} tone="porcelain" />
        <Stat label="On the way" value={count("approved") + count("slicing") + count("printing")} tone="sun" />
        <Stat label="Printed" value={count("printed")} tone="mint" />
        <Stat label="Sent back" value={count("rejected") + count("failed")} tone="cream" />
      </div>

      <TicketGroup title="Still in the kitchen" empty="Nothing waiting — everything you sent has come back." jobs={active} />
      {finished.length > 0 && <TicketGroup title="Done and sent back" jobs={finished} />}
    </div>
  );
}

function TicketGroup({ title, empty, jobs }: { title: string; empty?: string; jobs: Awaited<ReturnType<typeof listJobsFor>> }) {
  return (
    <section>
      <h2 className="m-0 mb-[14px] font-display text-[22px] text-ink">
        {title} <span className="font-mono text-[15px] text-ink-3">({jobs.length})</span>
      </h2>
      {jobs.length === 0 ? (
        <p className="m-0 text-[15px] text-ink-2">{empty}</p>
      ) : (
        <ul className="m-0 grid list-none gap-[16px] p-0 md:grid-cols-2">
          {jobs.map((job) => (
            <li key={job.id}>
              <JobTicket job={job} href={`/prints/${job.id}`} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
