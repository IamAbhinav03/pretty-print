import { useState, type ReactNode } from "react";

import { useJob, useUpdateJob } from "@client/lib/api";
import { IdChip, JobBadge, PlateBadge, WarnTag } from "@client/ui/badge";
import { Button } from "@client/ui/button";
import { Dialog, Drawer } from "@client/ui/overlay";
import { FilamentChip, PartThumb, type Thumbable } from "@client/ui/part-thumb";
import { PixelIcon } from "@client/ui/pixel/icons";
import { BlocksKey, PrintProgress } from "@client/ui/progress";
import { Fact } from "@client/ui/surface";
import { useToast } from "@client/ui/toast";
import type { CopyView, JobView, PartView } from "@shared/api";
import { formatGrams, formatSize, placeInLine, relativeTime } from "@shared/format";
import { JOB_STATUS_HINT } from "@shared/progress";

import { useDrawPart } from "./pictures";
import { asWaiting, canWithdraw, hidePlates, isMoving, plural, runLabel, runsOf, thumbOf } from "./words";

/** Everything about one of your prints: each part, where every copy is, and Cancel while it is still only waiting. */
export function JobDrawer({ job: picked, onClose }: { job: JobView | null; onClose: () => void }) {
  // Keep the last one on screen while the drawer slides away.
  const [last, setLast] = useState(picked);
  if (picked && picked !== last) setLast(picked);
  const live = useJob(picked?.code);
  const job = (picked && live.data?.code === picked.code ? live.data : null) ?? picked ?? last;
  const [asking, setAsking] = useState(false);

  return (
    <>
      <Drawer
        open={Boolean(picked)}
        onClose={onClose}
        title={job?.title ?? ""}
        kicker={
          job && (
            <>
              <IdChip code={job.code} />
              <JobBadge status={job.status} size="s" />
            </>
          )
        }
        footer={
          job && canWithdraw(job) ? (
            <>
              <span className="mr-auto text-[0.84rem] text-quiet">Changed your mind? You can cancel it while it waits.</span>
              <Button kind="danger" icon="trash" onClick={() => setAsking(true)}>
                Cancel print
              </Button>
            </>
          ) : undefined
        }
      >
        {job && <Body job={job} />}
      </Drawer>
      {job && <CancelDialog job={job} open={asking} onClose={() => setAsking(false)} onDone={onClose} />}
    </>
  );
}

function Body({ job }: { job: JobView }) {
  const draw = useDrawPart(job.parts);
  const showProgress = isMoving(job) || (job.status === "done" && job.counts.printed > 0);
  // Only plates that went to a printer: ones still being laid out are never mentioned.
  const printingPlates = job.plates.filter((p) => p.status === "sending" || p.status === "printing" || p.status === "printed");
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="m-0 text-[0.95rem] text-quiet">{JOB_STATUS_HINT[job.status]}.</p>
          {job.place != null && (
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <PixelIcon name="queue" size={12} className="text-quiet" />
              {placeInLine(job.place)}
            </span>
          )}
        </div>
        {job.status === "rejected" && <WhyRejected job={job} />}
        {showProgress && (
          <div className="flex flex-col gap-2.5">
            <PrintProgress counts={asWaiting(job.counts)} />
            <BlocksKey plates={false} />
          </div>
        )}
        <dl className="m-0 grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Fact label="Sent">{relativeTime(job.createdAt)}</Fact>
          <Fact label="Copies">{job.counts.total}</Fact>
          <Fact label="Weight">
            {job.grams != null ? (
              <>
                <span className="font-mono text-[0.9rem]">{formatGrams(job.grams)}</span> <span className="text-quiet">in all</span>
              </>
            ) : (
              <span className="text-faint">—</span>
            )}
          </Fact>
        </dl>
        {job.note && (
          <div>
            <div className="text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">Your note</div>
            <p className="m-0 mt-1 whitespace-pre-line text-[0.94rem]">{job.note}</p>
          </div>
        )}
      </div>

      <Block title="Parts" aside={plural(job.parts.length, "part")}>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {job.parts.map((part) => (
            <PartCard key={part.id} part={part} draw={draw} stopped={job.state !== "active" && job.state !== "review"} />
          ))}
        </ul>
      </Block>

      {printingPlates.length > 0 && (
        <Block title="Plates" aside={plural(printingPlates.length, "plate")}>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {printingPlates.map((plate) => (
              <li key={plate.code} className="px inline-flex items-center gap-2 bg-well px-2.5 py-1.5">
                <IdChip code={plate.code} />
                <PlateBadge status={plate.status} size="s" />
              </li>
            ))}
          </ul>
        </Block>
      )}
    </div>
  );
}

const NO_REASON = "No reason given. Ask at the makerspace.";

/** Why none of it will print: the admin's reason for the whole print, or a pointer to each file's own. Admins may give no reason. */
function WhyRejected({ job }: { job: JobView }) {
  const out = job.parts.filter((p) => p.rejected);
  const said = out.filter((p) => p.rejected?.reason.trim()).length;
  const why =
    job.remarks?.trim() ||
    (said === 0 ? null : said < out.length ? "Some files say why below." : job.parts.length === 1 ? "The file says why below." : "Each file says why below.");
  return (
    <div className="px flex gap-3 bg-fail-wash p-4 [--px-c:color-mix(in_srgb,var(--color-fail)_40%,var(--color-fail-wash))]">
      <PixelIcon name="warning" size={18} className="mt-[1px] flex-none text-fail-deep" />
      <div className="min-w-0">
        <div className="font-semibold text-fail-deep">Why it is not printing</div>
        <p className={`m-0 mt-1 whitespace-pre-line text-[0.94rem] ${why ? "text-text" : "text-quiet"}`}>{why ?? NO_REASON}</p>
        {why && <p className="m-0 mt-2 text-[0.84rem] text-quiet">Fix it and send it again as a new print.</p>}
      </div>
    </div>
  );
}

function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-rule pb-2">
        <h3 className="m-0 text-[0.95rem] font-bold">{title}</h3>
        {aside && <span className="text-[0.84rem] text-quiet">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function PartCard({ part, draw, stopped }: { part: PartView; draw: (part: Thumbable) => void; /** Rejected or cancelled: waiting copies will not print. */ stopped: boolean }) {
  return (
    <li className="px flex flex-col gap-3 bg-card p-3.5 [--px-c:var(--color-rule)]">
      <div className="flex gap-3.5">
        <PartThumb part={thumbOf(part)} size={72} draw={draw} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="min-w-0">
            <div className="truncate font-semibold" title={part.modelName}>
              {part.modelName}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 text-[0.8rem]">
              <IdChip code={part.code} copy={false} />
              {part.size && <span className="font-mono text-[0.78rem] text-faint">{formatSize(part.size)}</span>}
            </div>
          </div>
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-[0.88rem] sm:grid-cols-3">
            <Small label="Filament">
              <FilamentChip material={part.material} colourName={part.colourName} colourHex={part.colourHex} />
            </Small>
            <Small label="Copies">
              <span className={`tnum font-semibold ${part.rejected ? "text-faint line-through" : ""}`}>{part.quantity}</span>
            </Small>
            <Small label="Weight">
              {part.weighing ? (
                <span className="text-quiet">Weighing…</span>
              ) : part.grams != null ? (
                <span>
                  <span className="font-mono font-semibold">{formatGrams(part.grams)}</span>
                  <span className="text-quiet"> each</span>
                </span>
              ) : (
                <span className="text-faint">—</span>
              )}
            </Small>
          </dl>
        </div>
      </div>
      {part.rejected && (
        <div className="flex flex-col items-start gap-1.5 rounded-[7px_4px_8px_5px/5px_8px_4px_7px] border-[1.5px] border-dashed border-fail-deep bg-fail-wash px-3 py-2.5">
          <WarnTag>Rejected: not printing</WarnTag>
          <p className={`m-0 whitespace-pre-line text-[0.92rem] ${part.rejected.reason.trim() ? "" : "text-quiet"}`}>{part.rejected.reason.trim() || NO_REASON}</p>
        </div>
      )}
      <ul className="m-0 flex list-none flex-col border-t border-rule/70 p-0 pt-2 empty:hidden">
        {runsOf(hidePlates(part.copies)).map((run) => (
          <li key={run.from} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5 text-[0.88rem]">
            <span className="tnum text-quiet">{runLabel(run)}</span>
            <Where copy={run.copy} stopped={stopped} />
          </li>
        ))}
      </ul>
    </li>
  );
}

function Small({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.72rem] font-semibold uppercase tracking-[0.06em] text-faint">{label}</dt>
      <dd className="m-0 mt-0.5">{children}</dd>
    </div>
  );
}

const DOT: Record<CopyView["state"], string> = { printed: "bg-done", printing: "bg-run", planned: "bg-plan", waiting: "bg-card" };

/** Where one copy (or a run of them) is, in words. */
function Where({ copy, stopped }: { copy: CopyView; stopped: boolean }) {
  const plate = copy.plate && <IdChip code={copy.plate.code} />;
  return (
    <span className="inline-flex items-center gap-2 font-medium">
      <span aria-hidden className={`size-[10px] flex-none rounded-full border-[1.5px] border-ink ${DOT[copy.state]} ${copy.state === "printing" ? "throb" : ""}`} />
      {copy.state === "printed" ? (
        <>
          <span className="inline-flex items-center gap-1 text-done-deep">
            Printed <PixelIcon name="check" size={12} />
          </span>
          {plate}
        </>
      ) : copy.state === "printing" ? (
        <>
          <span className="text-run-deep">Printing on</span>
          {plate}
        </>
      ) : copy.state === "planned" ? (
        <>
          <span className="text-plan-deep">On plate</span>
          {plate}
        </>
      ) : (
        <span className="text-quiet">{stopped ? "Not printed" : "Waiting"}</span>
      )}
    </span>
  );
}

/** "Cancel this print?": from the drawer, or a card's right-click menu. */
export function CancelDialog({ job, open, onClose, onDone }: { job: JobView; open: boolean; onClose: () => void; onDone: () => void }) {
  const update = useUpdateJob();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setError(null);
    update.reset();
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Cancel this print?"
      footer={
        <>
          <Button onClick={close}>Keep it</Button>
          <Button
            kind="danger"
            icon="trash"
            busy={update.isPending && "Cancelling"}
            onClick={() =>
              update.mutate(
                { code: job.code, state: "withdrawn" },
                {
                  onSuccess: () => {
                    toast.say(`${job.code} is cancelled.`);
                    close();
                    onDone();
                  },
                  onError: (e) => {
                    setError(e.message);
                    toast.oops(e);
                  },
                },
              )
            }
          >
            Cancel print
          </Button>
        </>
      }
    >
      <p className="m-0 text-quiet">
        <span className="font-semibold text-text">{job.title}</span> (<IdChip code={job.code} copy={false} />) will be cancelled{job.place != null ? " and lose its place in line" : ""}. To print it later, send it again.
      </p>
      {error && (
        <p role="alert" className="m-0 mt-4 flex items-start gap-1.5 text-[0.9rem] font-medium text-back-deep">
          <PixelIcon name="warning" size={12} className="mt-[4px] flex-none" />
          {error}
        </p>
      )}
    </Dialog>
  );
}
