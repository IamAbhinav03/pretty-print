import type { Metadata } from "next";

import { JobTicket } from "@/components/job-ticket";
import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";
import { EmptyState, LinkTabs } from "@/components/ui";
import { jobRef, listAllJobs } from "@/lib/jobs";

import { QueueBoard, type QueueRow } from "./queue-board";

export const metadata: Metadata = { title: "Queue" };

type Props = { searchParams: Promise<{ view?: string }> };

export default function QueuePage({ searchParams }: Props) {
  return (
    <Page>
      <PageHeader
        kicker="The pass"
        title="Queue"
        lead="Models waiting for a look. Pick several, check each one on the bed, and send them to a printer together."
      />
      <RoleGate role="admin">
        <Queue searchParams={searchParams} />
      </RoleGate>
    </Page>
  );
}

async function Queue({ searchParams }: Props) {
  const { view } = await searchParams;
  const showRejected = view === "rejected";
  const [waiting, rejected] = await Promise.all([listAllJobs(["in_review"]), listAllJobs(["rejected"])]);

  return (
    <div className="flex flex-col gap-[22px]">
      <LinkTabs
        ariaLabel="Queue views"
        tabs={[
          { href: "/queue", label: "Waiting", count: waiting.length, current: !showRejected },
          { href: "/queue?view=rejected", label: "Sent back", count: rejected.length, current: showRejected },
        ]}
      />

      {showRejected ? (
        rejected.length === 0 ? (
          <EmptyState title="Nothing sent back">Prints you reject show up here with your remarks.</EmptyState>
        ) : (
          <ul className="m-0 grid list-none gap-[16px] p-0 md:grid-cols-2 xl:grid-cols-3">
            {rejected
              .sort((a, b) => (b.rejectedAt?.getTime() ?? 0) - (a.rejectedAt?.getTime() ?? 0))
              .map((job) => (
                <li key={job.id}>
                  <JobTicket job={job} href={`/prints/${job.id}`} showOwner />
                </li>
              ))}
          </ul>
        )
      ) : waiting.length === 0 ? (
        <EmptyState title="Nothing waiting. Enjoy the quiet.">
          New requests land here as soon as someone sends a model.
        </EmptyState>
      ) : (
        <QueueBoard
          rows={waiting.map(
            (job): QueueRow => ({
              id: job.id,
              ref: jobRef(job.id),
              title: job.title,
              owner: job.owner.name,
              quantity: job.quantity,
              material: job.materialPref,
              colourName: job.colourName,
              colourHex: job.colourHex,
              grams: job.estimateGrams,
              seconds: job.estimateSeconds,
              size: job.size,
              purpose: job.purpose,
              createdAt: job.createdAt.toISOString(),
            }),
          )}
        />
      )}
    </div>
  );
}
