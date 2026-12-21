import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Page } from "@/components/page";
import { FlashToast } from "@/components/flash-toast";
import { PageHeader } from "@/components/page-header";
import { RefreshWhile } from "@/components/refresh-while";
import { Chip, Panel, Spinner, Stat, StatusChip, Stepper, buttonClass } from "@/components/ui";
import { ModelPreview } from "@/components/viewer/model-preview";
import { formatBytes, formatDuration, formatGrams, relativeTime } from "@/lib/format";
import { currentUser, getVisibleJob, jobRef } from "@/lib/jobs";
import { materialById } from "@/lib/materials";
import type { JobStatus } from "@/lib/status";

import { ReopenButton } from "./reopen-button";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: jobRef(Number(id) || 0) };
}

const TRACK: JobStatus[] = ["in_review", "slicing", "approved", "printing", "printed"];
const TRACK_STEPS = [
  { label: "In review", hint: "An admin looks it over" },
  { label: "Slicing", hint: "Put on a plate" },
  { label: "Approved", hint: "Waiting for a printer" },
  { label: "Printing", hint: "On the bed" },
  { label: "Printed", hint: "Ready to collect" },
];

export default async function PrintPage({ params, searchParams }: Props) {
  const [{ id }, { sent }] = await Promise.all([params, searchParams]);
  const viewer = await currentUser();
  const job = await getVisibleJob(Number(id), viewer);
  if (!job) notFound();

  const material = materialById(job.materialPref);
  const turnedBack = job.status === "rejected" || job.status === "failed";
  const backHref = viewer.role === "admin" ? (job.status === "rejected" ? "/queue?view=rejected" : "/queue") : "/prints";
  const weighing = job.estimateState === "pending";

  return (
    <Page>
      {sent === "1" && <FlashToast message={`${jobRef(job.id)} is in the queue. An admin will look it over.`} />}
      <RefreshWhile active={weighing} />
      <PageHeader
        kicker={`${jobRef(job.id)} · sent ${relativeTime(job.createdAt)}${viewer.role === "admin" ? ` by ${job.owner.name}` : ""}`}
        title={job.title}
        actions={
          <>
            <StatusChip status={job.status} />
            <Link href={backHref} className={buttonClass({ variant: "ghost", size: "sm" })}>
              {viewer.role === "admin" ? "Back to the queue" : "All my prints"}
            </Link>
          </>
        }
      />

      {turnedBack && (
        <Panel
          tone="cherry"
          title={job.status === "rejected" ? "Sent back by the admin" : "This print failed"}
          className="mb-[24px]"
          actions={
            viewer.role === "user" ? (
              <Link href="/new" className={buttonClass({ variant: "ghost", size: "sm" })}>
                Send a fixed version
              </Link>
            ) : job.status === "rejected" ? (
              <ReopenButton id={job.id} />
            ) : undefined
          }
        >
          <p className="m-0 whitespace-pre-line text-[16.5px] leading-[1.55] text-ink">
            {job.remarks || "No remarks were left."}
          </p>
          {job.rejectedAt && (
            <p className="m-0 mt-[10px] font-mono text-[12px] uppercase tracking-[0.06em] text-ink-3">
              {relativeTime(job.rejectedAt)}
            </p>
          )}
        </Panel>
      )}

      {!turnedBack && (
        <div className="mb-[26px] rounded-panel border-[3px] border-ink bg-porcelain px-[20px] py-[18px] shadow-stamp">
          <Stepper steps={TRACK_STEPS} current={job.status === "printed" ? TRACK.length : TRACK.indexOf(job.status)} />
        </div>
      )}

      <div className="grid items-start gap-[22px] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel tone="aqua" title="The model" padded={false}>
          <ModelPreview
            url={`/api/jobs/${job.id}/model`}
            format={job.modelFormat}
            colour={!job.colourHex || job.colourName === "Any colour" ? "#d9d4c7" : job.colourHex}
            fileName={job.modelName}
            height={420}
          />
          <div className="flex flex-wrap gap-[8px] border-t-[3px] border-ink bg-cream-2 px-[16px] py-[12px]">
            <Chip tone="porcelain">{job.modelName}</Chip>
            <Chip tone="porcelain">{formatBytes(job.modelBytes)}</Chip>
            <a
              href={`/api/jobs/${job.id}/model?download=1`}
              className="ml-auto font-mono text-[12.5px] font-bold uppercase tracking-[0.06em] text-ink underline decoration-2 underline-offset-4 hover:text-cherry-dk"
            >
              Download
            </a>
          </div>
        </Panel>

        <div className="flex flex-col gap-[18px]">
          <div className="grid grid-cols-2 gap-[14px]">
            <Stat
              label={job.quantity > 1 ? `Filament, all ${job.quantity}` : "Filament"}
              value={weighing ? "…" : formatGrams(job.estimateGrams == null ? null : job.estimateGrams * job.quantity)}
              tone="sun"
            />
            <Stat
              label={job.quantity > 1 ? `Print time, all ${job.quantity}` : "Print time"}
              value={weighing ? "…" : formatDuration(job.estimateSeconds == null ? null : job.estimateSeconds * job.quantity)}
              tone="aqua"
            />
          </div>
          {weighing && <Spinner label="Still weighing it on the slicer…" />}
          {job.estimateState === "failed" && (
            <p className="m-0 text-[14.5px] text-ink-2">
              The quick estimate could not slice this model. The admin will slice it properly.
            </p>
          )}

          <Panel tone="sun" title="What was asked for" foot>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-[18px] gap-y-[12px] text-[15.5px]">
              <Term>How many</Term>
              <dd className="m-0 font-bold">{job.quantity}</dd>
              <Term>Material</Term>
              <dd className="m-0">
                <span className="font-bold">{material.label}</span>
                <span className="text-ink-2"> — {material.hint}</span>
              </dd>
              <Term>Colour</Term>
              <dd className="m-0">
                <Chip tone="porcelain" dot={job.colourHex ?? undefined}>
                  {job.colourName}
                </Chip>
              </dd>
              <Term>Notes</Term>
              <dd className="m-0 whitespace-pre-line leading-[1.5]">
                {job.purpose ? job.purpose : <span className="text-ink-3">None given.</span>}
              </dd>
            </dl>
            <p className="m-0 mt-[16px] border-t-2 border-dashed border-rule pt-[12px] text-[13.5px] leading-[1.45] text-ink-3">
              Material and colour are a request — the admin picks what is loaded on the printer.
            </p>
          </Panel>
        </div>
      </div>
    </Page>
  );
}

function Term({ children }: { children: React.ReactNode }) {
  return (
    <dt className="pt-[2px] font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-ink-3">{children}</dt>
  );
}
