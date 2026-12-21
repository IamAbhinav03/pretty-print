import type { Metadata } from "next";
import Link from "next/link";

import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { PlateStatusChip } from "@/components/plate-status-chip";
import { RefreshWhile } from "@/components/refresh-while";
import { RoleGate } from "@/components/role-gate";
import { Chip, EmptyState, buttonClass } from "@/components/ui";
import { formatDuration, formatGrams, relativeTime } from "@/lib/format";
import { listPlates, plateRef } from "@/lib/plates";

export const metadata: Metadata = { title: "Plates" };

export default function PlatesPage() {
  return (
    <Page>
      <PageHeader
        kicker="On the bed"
        title="Plates"
        lead="Each plate is a set of jobs sliced together for one printer, with the settings they were printed with."
        actions={
          <Link href="/queue" className={buttonClass({ variant: "ghost" })}>
            Build one from the queue
          </Link>
        }
      />
      <RoleGate role="admin">
        <Plates />
      </RoleGate>
    </Page>
  );
}

async function Plates() {
  const plates = await listPlates();
  if (plates.length === 0) {
    return (
      <EmptyState
        title="No plates yet"
        action={
          <Link href="/queue" className={buttonClass({ variant: "ghost" })}>
            Open the queue
          </Link>
        }
      >
        Pick prints in the queue, inspect them on the bed, and slice them into a plate.
      </EmptyState>
    );
  }
  return (
    <>
      <RefreshWhile active={plates.some((p) => p.status === "slicing" || p.status === "sending")} />
      <ul className="m-0 grid list-none gap-[16px] p-0 md:grid-cols-2 xl:grid-cols-3">
        {plates.map((plate) => (
          <li key={plate.id}>
            <Link
              href={`/plates/${plate.id}`}
              className="ticket lift group block rounded-card border-[3px] border-ink bg-porcelain text-ink no-underline shadow-stamp focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cherry-dk"
            >
              <div className="flex items-center justify-between gap-[10px] border-b-2 border-dashed border-rule px-[18px] pb-[10px] pt-[16px]">
                <span className="font-mono text-[13px] font-bold tracking-[0.08em] text-ink-2">
                  {plateRef(plate.id)} · {plate.printer.name}
                </span>
                <PlateStatusChip status={plate.status} size="sm" />
              </div>
              <div className="px-[18px] pb-[16px] pt-[12px]">
                <p className="m-0 line-clamp-2 font-display text-[19px] leading-tight group-hover:underline group-hover:decoration-[3px] group-hover:underline-offset-4">
                  {plate.titles.join(", ")}
                </p>
                <div className="mt-[10px] flex flex-wrap gap-[6px]">
                  <Chip tone="porcelain">
                    {plate.pieces} {plate.pieces === 1 ? "piece" : "pieces"}
                  </Chip>
                  <Chip tone="porcelain" dot={plate.colourHex}>
                    {plate.material} · {plate.colourName}
                  </Chip>
                  {plate.grams != null && <Chip tone="porcelain">{formatGrams(plate.grams)}</Chip>}
                  {plate.seconds != null && <Chip tone="porcelain">{formatDuration(plate.seconds)}</Chip>}
                </div>
                <p className="m-0 mt-[12px] font-mono text-[12px] uppercase tracking-[0.06em] text-ink-3">
                  Made {relativeTime(plate.createdAt)}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
