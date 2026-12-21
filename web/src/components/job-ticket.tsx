import Link from "next/link";

import { Chip, StatusChip } from "@/components/ui";
import type { Job } from "@/lib/db/schema";
import { formatGrams, relativeTime } from "@/lib/format";
import { jobRef } from "@/lib/jobs";
import { materialById } from "@/lib/materials";

/**
 * One job as a docket: reference and status on the stub, the name large,
 * what was asked for underneath. Rejected tickets show the first line of the
 * remarks so nobody has to open it to learn why.
 */
export function JobTicket({ job, href, showOwner }: { job: Job & { owner?: { name: string } }; href: string; showOwner?: boolean }) {
  const rejected = job.status === "rejected" || job.status === "failed";
  return (
    <Link
      href={href}
      className="ticket lift group relative block rounded-card border-[3px] border-ink bg-porcelain text-ink no-underline shadow-stamp focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cherry-dk"
    >
      <div className="flex items-center justify-between gap-[10px] border-b-2 border-dashed border-rule px-[18px] pb-[10px] pt-[16px]">
        <span className="font-mono text-[13px] font-bold tracking-[0.08em] text-ink-2">{jobRef(job.id)}</span>
        <StatusChip status={job.status} size="sm" />
      </div>
      <div className="px-[18px] pb-[16px] pt-[12px]">
        <h3 className="m-0 font-display text-[21px] leading-tight group-hover:underline group-hover:decoration-[3px] group-hover:underline-offset-4">
          {job.title}
        </h3>
        <div className="mt-[10px] flex flex-wrap gap-[6px]">
          <Chip tone="porcelain">× {job.quantity}</Chip>
          <Chip tone="porcelain">{materialById(job.materialPref).label}</Chip>
          <Chip tone="porcelain" dot={job.colourHex ?? undefined}>
            {job.colourName}
          </Chip>
          {job.estimateGrams != null && <Chip tone="porcelain">{formatGrams(job.estimateGrams * job.quantity)}</Chip>}
        </div>
        {rejected && job.remarks && (
          <p className="m-0 mt-[12px] line-clamp-2 border-l-[4px] border-cherry-dk pl-[10px] text-[14.5px] leading-[1.45] text-ink">
            {job.remarks}
          </p>
        )}
        <p className="m-0 mt-[12px] font-mono text-[12px] uppercase tracking-[0.06em] text-ink-3">
          {showOwner && job.owner ? `${job.owner.name} · ` : ""}
          Sent {relativeTime(job.createdAt)}
        </p>
      </div>
    </Link>
  );
}
