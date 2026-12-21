import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FlashToast } from "@/components/flash-toast";
import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { PlateStatusChip } from "@/components/plate-status-chip";
import { RefreshWhile } from "@/components/refresh-while";
import { RoleGate } from "@/components/role-gate";
import { Chip, Panel, Spinner, Stat, StatusChip, buttonClass } from "@/components/ui";
import { formatBytes, formatDuration, formatGrams, relativeTime } from "@/lib/format";
import { jobRef } from "@/lib/jobs";
import { getPlate, plateRef } from "@/lib/plates";
import { describeSettings } from "@/lib/print-settings";

import { PlateActions } from "./plate-actions";
import { SendPanel } from "./send-panel";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: plateRef(Number(id) || 0) };
}

export default async function PlatePage({ params, searchParams }: Props) {
  return (
    <Page>
      <RoleGate role="admin">
        <PlateDetail params={params} searchParams={searchParams} />
      </RoleGate>
    </Page>
  );
}

async function PlateDetail({ params, searchParams }: Props) {
  const [{ id }, { new: fresh }] = await Promise.all([params, searchParams]);
  const plate = await getPlate(Number(id));
  if (!plate) notFound();
  const pieces = plate.items.reduce((n, i) => n + i.copies, 0);
  const working = plate.status === "slicing" || plate.status === "sending";

  return (
    <>
      {fresh === "1" && <FlashToast message={`${plateRef(plate.id)} is slicing on the ${plate.printer.name} profile.`} tone="info" />}
      <RefreshWhile active={working} everyMs={2000} />
      <PageHeader
        kicker={`${plateRef(plate.id)} · made ${relativeTime(plate.createdAt)}`}
        title={`${plate.printer.name} plate`}
        lead={`${plate.items.length} ${plate.items.length === 1 ? "print" : "prints"}, ${pieces} ${pieces === 1 ? "piece" : "pieces"} in ${plate.material} · ${plate.colourName}.`}
        actions={
          <>
            <PlateStatusChip status={plate.status} />
            <Link href="/plates" className={buttonClass({ variant: "ghost", size: "sm" })}>
              All plates
            </Link>
          </>
        }
      />

      {plate.status === "slicing" && (
        <Panel tone="sun" title="Slicing" className="mb-[24px]">
          <Spinner label="Bambu Studio is slicing the plate. This page updates by itself." />
        </Panel>
      )}

      {plate.status === "failed" && plate.printError && (
        <Panel tone="cherry" title="The print did not finish" className="mb-[24px]" actions={<PlateActions id={plate.id} status={plate.status} printed />}>
          <p className="m-0 text-[16.5px] leading-[1.5] text-ink">{plate.printError}</p>
          <p className="m-0 mt-[8px] text-[14.5px] text-ink-2">
            Put its prints back in the queue to plate them again, or leave them marked as failed.
          </p>
        </Panel>
      )}

      {plate.status === "failed" && !plate.printError && (
        <Panel tone="cherry" title="The slicer said no" className="mb-[24px]" actions={<PlateActions id={plate.id} status={plate.status} />}>
          <p className="m-0 text-[16.5px] leading-[1.5] text-ink">{plate.error ?? "Slicing failed."}</p>
          <p className="m-0 mt-[8px] text-[14.5px] text-ink-2">
            The prints went back to the queue. Slice again, or cancel and plate them differently.
          </p>
          {plate.errorDetail && (
            <details className="mt-[12px]">
              <summary className="cursor-pointer font-mono text-[12.5px] font-bold uppercase tracking-[0.06em] text-ink-2">
                What the slicer printed
              </summary>
              <pre className="m-0 mt-[8px] max-h-[260px] overflow-auto whitespace-pre-wrap rounded-card border-2 border-ink bg-cream-2 p-[12px] font-mono text-[12px] leading-[1.5]">
                {plate.errorDetail}
              </pre>
            </details>
          )}
        </Panel>
      )}

      {plate.status !== "slicing" && plate.status !== "failed" && plate.grams != null && (
        <div className="mb-[24px] grid grid-cols-2 gap-[14px] md:grid-cols-4">
          <Stat label="Filament" value={formatGrams(plate.grams)} tone="sun" />
          <Stat label="Print time" value={formatDuration(plate.seconds)} tone="aqua" />
          <Stat label={plate.status === "printed" ? "Printed" : "Pieces"} value={pieces} tone={plate.status === "printed" ? "mint" : "porcelain"} />
          <Stat label={plate.supportUsed ? "Supports used" : "No supports"} value={plate.supportUsed ? "Yes" : "No"} tone="mint" />
        </div>
      )}

      {["ready", "sending", "printing"].includes(plate.status) && (
        <div className="mb-[24px]">
          <SendPanel
            plateId={plate.id}
            status={plate.status}
            taskName={plate.taskName}
            printerId={plate.printer.id}
            printerName={plate.printer.name}
            configured={Boolean(plate.printer.host && plate.printer.serial && plate.printer.accessCode)}
            material={plate.material}
            colourHex={plate.colourHex}
          />
        </div>
      )}

      {(plate.plateCount ?? 1) > 1 && (
        <p className="m-0 mb-[20px] rounded-card border-[3px] border-ink bg-sun-wash px-[16px] py-[12px] text-[15px] text-ink">
          This did not fit on one bed: the slicer made {plate.plateCount} plates. Only the first is sent to the printer, so
          take some prints off and plate them separately.
        </p>
      )}

      <div className="grid items-start gap-[22px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel tone="aqua" title="On this plate" padded={false}>
          <ul className="m-0 list-none p-0">
            {plate.items.map(({ job, copies, placement }) => (
              <li key={job.id} className="flex flex-wrap items-center gap-[10px] border-b-2 border-dashed border-rule px-[18px] py-[12px] last:border-b-0">
                <span className="font-mono text-[12.5px] font-bold tracking-[0.08em] text-ink-3">{jobRef(job.id)}</span>
                <Link href={`/prints/${job.id}`} className="font-display text-[18px] text-ink underline-offset-4 hover:underline">
                  {job.title}
                </Link>
                <span className="ml-auto flex flex-wrap items-center gap-[6px]">
                  <Chip tone="porcelain">× {copies}</Chip>
                  {placement.paint.enforce.length + placement.paint.block.length > 0 && <Chip tone="sunWash">Painted</Chip>}
                  <StatusChip status={job.status} size="sm" />
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          tone="sun"
          title="Sliced with"
          foot
          actions={plate.status === "ready" ? <PlateActions id={plate.id} status={plate.status} /> : undefined}
        >
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-[18px] gap-y-[10px] text-[15px]">
            <Term>Printer</Term>
            <dd className="m-0 font-bold">{plate.printer.machinePreset}</dd>
            <Term>Process</Term>
            <dd className="m-0">{plate.processPreset}</dd>
            <Term>Filament</Term>
            <dd className="m-0">
              {plate.filamentPreset}
              <span className="ml-[8px] inline-block align-middle">
                <Chip tone="porcelain" dot={plate.colourHex}>
                  {plate.colourName}
                </Chip>
              </span>
            </dd>
            <Term>Plate</Term>
            <dd className="m-0">{plate.bedType}</dd>
            <Term>Settings</Term>
            <dd className="m-0">{describeSettings(plate.settings)}</dd>
            <Term>Layout</Term>
            <dd className="m-0">{plate.arrange ? "Arranged by the slicer" : "As placed on the bed"}</dd>
            {plate.notes && (
              <>
                <Term>Notes</Term>
                <dd className="m-0 whitespace-pre-line">{plate.notes}</dd>
              </>
            )}
          </dl>

          {plate.outputPath && plate.status !== "cancelled" && (
            <div className="mt-[18px] flex flex-wrap items-center gap-[12px] border-t-2 border-dashed border-rule pt-[16px]">
              <a href={`/api/plates/${plate.id}/file`} className={buttonClass({ variant: "secondary" })}>
                Download sliced 3MF
              </a>
              <span className="font-mono text-[12px] uppercase tracking-[0.06em] text-ink-3">
                {formatBytes(plate.outputBytes)} · G-code inside
              </span>
              <p className="m-0 w-full text-[14px] leading-[1.45] text-ink-2">
                Open it in Bambu Studio to check it, or print it from there if the {plate.printer.name} is not connected here.
              </p>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

function Term({ children }: { children: React.ReactNode }) {
  return <dt className="pt-[2px] font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-ink-3">{children}</dt>;
}
