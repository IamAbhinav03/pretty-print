import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";

import type { CopyView, JobView, PartView } from "@shared/api";
import { formatBytes, formatGrams, formatSize, placeInLine, relativeTime } from "@shared/format";
import { RequestError, useJob, useRejectPart, useRestorePart, useUpdateJob } from "@client/lib/api";
import { IdChip, JobBadge, Tag, WarnTag } from "@client/ui/badge";
import { Button, ButtonLink } from "@client/ui/button";
import { Creature, cheerBuddy, sadBuddy } from "@client/ui/creature";
import { Drawer } from "@client/ui/overlay";
import { FilamentChip } from "@client/ui/part-thumb";
import { PixelIcon, type IconName } from "@client/ui/pixel/icons";
import { BlocksKey, PrintProgress } from "@client/ui/progress";
import { TextArea } from "@client/ui/fields";
import { EmptyState, SpotArt } from "@client/ui/scene";
import { Swatch } from "@client/ui/select";
import { Fact, Skeleton } from "@client/ui/surface";
import { Tabs, Tip } from "@client/ui/tabs";
import { useToast } from "@client/ui/toast";

import { PartEditor } from "./part-editor";
import { canPlate, plural, rejectLock, sendBackLock } from "./rules";
import type { SendBackTarget } from "./send-back";

/* One 3D view at a time, and only once a drawer opens: three.js is heavy. */
const ModelViewer = lazy(() => import("@client/ui/model-viewer"));

/**
 * Everything about one print, for an admin: who sent it, what they said,
 * each part in 3D with its settings, where every copy is, and what to do.
 * A new print waits in review: look over each file, reject any that cannot
 * be printed (with a reason its owner sees), then approve it into the queue.
 */
export function JobDrawer({ code, seed, onClose, onSendBack }: { code: string | null; seed?: JobView; onClose: () => void; onSendBack: (job: SendBackTarget) => void }) {
  // Keep showing the last job while the drawer slides away.
  const last = useRef<string | null>(code);
  if (code) last.current = code;
  const shown = code ?? last.current;
  const query = useJob(shown);
  const job = query.data ?? (seed?.code === shown ? seed : undefined);

  return (
    <Drawer
      open={Boolean(code)}
      onClose={onClose}
      width="42rem"
      title={job?.title ?? shown ?? ""}
      kicker={
        job && (
          <>
            <IdChip code={job.code} />
            <JobBadge status={job.status} size="s" />
          </>
        )
      }
      footer={job && <Actions job={job} onSendBack={onSendBack} />}
    >
      {job ? (
        <Body job={job} />
      ) : query.error ? (
        <EmptyState art="error" title={query.error instanceof RequestError && query.error.status === 404 ? "This print is not here" : "This print did not load"} size="s">
          {query.error.message}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12 w-2/3" />
          <Skeleton className="h-[15rem]" />
          <Skeleton className="h-24" />
        </div>
      )}
    </Drawer>
  );
}

function Body({ job }: { job: JobView }) {
  const [tab, setTab] = useState(job.parts[0]?.id ?? "");
  const part = job.parts.find((p) => p.id === tab) ?? job.parts[0];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Creature seed={job.owner.id} size={48} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{job.owner.name}</div>
          <div className="text-[0.86rem] text-quiet">
            <span className="font-mono text-[0.8rem]">{job.owner.code}</span> · sent {relativeTime(job.createdAt)}
            {job.doneAt && <> · done {relativeTime(job.doneAt)}</>}
          </div>
        </div>
        {job.place != null && <Tag tone="flame">{placeInLine(job.place)}</Tag>}
      </div>

      {job.state === "review" && (
        <div className="px flex gap-3 bg-plan-wash px-4 py-3 text-plan-deep [--px-c:transparent]">
          <PixelIcon name="eye" size={18} className="mt-0.5" />
          <div>
            <div className="text-[0.78rem] font-semibold uppercase tracking-[0.06em]">In review</div>
            <p className="mt-0.5 text-[0.94rem] text-text">
              Look over {job.parts.length === 1 ? "the file" : `each of the ${job.parts.length} files`}. Reject any that cannot be printed, then approve it to add it to the queue.
            </p>
          </div>
        </div>
      )}

      {job.state === "rejected" && (
        <div className="px flex gap-3 bg-fail-wash px-4 py-3 text-fail-deep [--px-c:transparent]">
          <PixelIcon name="x" size={18} className="mt-0.5" />
          <div>
            <div className="text-[0.78rem] font-semibold uppercase tracking-[0.06em]">Rejected</div>
            <p className="mt-0.5 text-[0.94rem] text-text">Every file was rejected, and its owner sees each reason. Put a file back to review it again.</p>
          </div>
        </div>
      )}

      {job.remarks && job.state === "sent_back" && (
        <div className="px flex gap-3 bg-back-wash px-4 py-3 text-back-deep [--px-c:transparent]">
          <PixelIcon name="back" size={18} className="mt-0.5" />
          <div>
            <div className="text-[0.78rem] font-semibold uppercase tracking-[0.06em]">Sent back</div>
            <p className="mt-0.5 whitespace-pre-line text-[0.94rem] text-text">{job.remarks}</p>
          </div>
        </div>
      )}

      {job.note && (
        <div>
          <div className="mb-1 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">Their note</div>
          <p className="whitespace-pre-line border-l-[3px] border-rule pl-3 text-[0.95rem] leading-relaxed">{job.note}</p>
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-[0.9rem] text-quiet">
            {plural(job.parts.length, "part")} · {plural(job.counts.total, "copy", "copies")} · <span className="font-mono text-[0.84rem]">{formatGrams(job.grams)}</span>
          </span>
          {job.plates.length > 0 && (
            <span className="flex flex-wrap items-center gap-2 text-[0.84rem] text-quiet">
              on {job.plates.map((p) => <PlateLink key={p.code} code={p.code} />)}
            </span>
          )}
        </div>
        <PrintProgress counts={job.counts} />
        <BlocksKey />
      </div>

      {part && (
        <section className="flex flex-col gap-3">
          {job.parts.length > 1 && (
            <Tabs
              label="Parts"
              size="s"
              value={part.id}
              onChange={setTab}
              className="w-full"
              items={job.parts.map((p) => ({
                value: p.id,
                label: (
                  <span className={`max-w-[10rem] truncate ${p.rejected ? "line-through decoration-fail-deep decoration-2" : ""}`}>
                    {p.modelName}
                    {p.rejected && <span className="sr-only"> (rejected)</span>}
                  </span>
                ),
                lead: p.rejected ? <PixelIcon name="warning" size={12} className="text-fail-deep" /> : <Swatch hex={p.colourHex} size={10} />,
              }))}
            />
          )}
          <PartPanel key={part.id} job={job} part={part} />
        </section>
      )}
    </div>
  );
}

function PartPanel({ job, part }: { job: JobView; part: PartView }) {
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const lock = rejectLock(job, part);
  return (
    <div className="flex flex-col gap-4">
      <div className="px squared relative h-[15rem] overflow-hidden bg-(--ui-picture) [--px-c:var(--color-rule)]">
        <Suspense
          fallback={
            <div className="grid size-full place-items-center">
              <SpotArt art="loading" />
            </div>
          }
        >
          <ModelViewer key={`${part.id}:${part.colourHex}`} url={part.modelUrl} format={part.modelFormat} colour={part.colourHex} label={part.modelName} className="size-full" />
        </Suspense>
        <span className="pointer-events-none absolute left-3 top-3">
          <FilamentChip material={part.material} colourName={part.colourName} colourHex={part.colourHex} className="bg-card/90 px-2 py-1" />
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold" title={part.modelName}>
            {part.modelName}
          </div>
          <IdChip code={part.code} />
        </div>
        {!editing && !part.rejected && (
          <Button kind="ghost" size="s" icon="pencil" onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
        {!part.rejected && !rejecting && job.state !== "done" && job.state !== "withdrawn" &&
          (lock ? (
            <Tip text={lock}>
              <span className="inline-flex" tabIndex={0} aria-label={`Reject file: ${lock}`}>
                <Button kind="ghost" size="s" icon="x" disabled tabIndex={-1}>
                  Reject file
                </Button>
              </span>
            </Tip>
          ) : (
            <Button kind="ghost" size="s" icon="x" onClick={() => setRejecting(true)}>
              Reject file
            </Button>
          ))}
        <ButtonLink href={part.modelUrl} download={part.modelName} size="s" icon="download">
          Download
        </ButtonLink>
      </div>

      {part.rejected ? (
        <Rejected job={job} part={part} />
      ) : (
        rejecting && <RejectForm job={job} part={part} onDone={() => setRejecting(false)} />
      )}

      {editing ? (
        <PartEditor job={job} part={part} onDone={() => setEditing(false)} />
      ) : (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <Fact label="Material">
            <FilamentChip material={part.material} colourName={part.colourName} colourHex={part.colourHex} />
          </Fact>
          <Fact label="Copies">
            <span className="tnum">{part.quantity}</span>
          </Fact>
          <Fact label="Size">
            <span className="font-mono text-[0.86rem]">{formatSize(part.size)}</span>
          </Fact>
          <Fact label="Weight">
            <span className="font-mono text-[0.86rem]">
              {part.weighing ? "weighing…" : part.grams == null ? "unknown" : part.quantity > 1 ? `${formatGrams(part.grams)} × ${part.quantity} = ${formatGrams(part.grams * part.quantity)}` : formatGrams(part.grams)}
            </span>
          </Fact>
          <Fact label="File">
            <span className="font-mono text-[0.86rem]">
              {part.modelFormat.toUpperCase()} · {formatBytes(part.modelBytes)}
            </span>
          </Fact>
        </dl>
      )}

      <Copies copies={part.copies} />
    </div>
  );
}

/* ---------- rejecting one file ---------- */

/** Why the file will not be printed, as its owner sees it, and the way back. */
function Rejected({ job, part }: { job: JobView; part: PartView }) {
  const toast = useToast();
  const restore = useRestorePart();
  const settled = job.state === "done" || job.state === "withdrawn";
  return (
    <div className="flex flex-wrap items-start gap-3 rounded-[7px_4px_8px_5px/5px_8px_4px_7px] border-[1.5px] border-dashed border-fail-deep bg-fail-wash px-4 py-3">
      <div className="min-w-0 flex-1">
        <WarnTag>Rejected</WarnTag>
        <p className="mt-1.5 whitespace-pre-line text-[0.94rem]">{part.rejected!.reason}</p>
        <p className="mt-1 text-[0.82rem] text-quiet">Its owner sees this. None of its copies will be printed.</p>
      </div>
      {!settled && (
        <Button
          size="s"
          icon="undo"
          busy={restore.isPending && "Putting back"}
          onClick={() =>
            restore.mutate(
              { code: job.code, n: part.n },
              { onSuccess: () => toast.say(`${part.code} is back in the print.`), onError: (e) => toast.oops(e) },
            )
          }
        >
          Put it back
        </Button>
      )}
    </div>
  );
}

/** Say what is wrong with the file, for its owner, and reject just that file. */
function RejectForm({ job, part, onDone }: { job: JobView; part: PartView; onDone: () => void }) {
  const toast = useToast();
  const reject = useRejectPart();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const last = job.parts.every((p) => p.id === part.id || p.rejected);
  return (
    <form
      className="flex flex-col gap-3 rounded-[7px_4px_8px_5px/5px_8px_4px_7px] border-[1.5px] border-dashed border-fail-deep bg-fail-wash px-4 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (reason.trim().length < 4) return setError("Say what is wrong with it. It is all they will see.");
        reject.mutate(
          { code: job.code, n: part.n, reason: reason.trim() },
          {
            onSuccess: () => {
              sadBuddy();
              toast.say(last ? `${job.code} is rejected: every file was.` : `${part.code} is rejected. The rest of the print carries on.`);
              onDone();
            },
            onError: (e) => (e instanceof RequestError && e.fields?.reason ? setError(e.fields.reason) : toast.oops(e)),
          },
        );
      }}
    >
      <TextArea
        label={`Why can't ${part.modelName} be printed?`}
        autoFocus
        rows={3}
        maxLength={500}
        value={reason}
        error={error}
        placeholder="The walls are too thin to print. Make them at least 1.2 mm."
        onChange={(e) => {
          setReason(e.target.value);
          setError(null);
        }}
      />
      <p className="m-0 text-[0.84rem] text-quiet">
        {last ? "This is the last file still in the print, so the whole print will be rejected." : "Only this file is left out. The rest of the print carries on."}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button kind="ghost" size="s" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" kind="danger" size="s" icon="x" busy={reject.isPending && "Rejecting"}>
          {last ? "Reject the print" : "Reject file"}
        </Button>
      </div>
    </form>
  );
}

/* ---------- where each copy is ---------- */

const COPY_LOOK: Record<CopyView["state"], { icon: IconName; word: string; tone: string }> = {
  printed: { icon: "check", word: "Printed", tone: "bg-done-wash text-done-deep" },
  printing: { icon: "printer", word: "Printing", tone: "bg-run-wash text-run-deep" },
  planned: { icon: "plate", word: "On plate", tone: "bg-plan-wash text-plan-deep" },
  waiting: { icon: "clock", word: "Waiting", tone: "bg-wait-wash text-wait-deep" },
};

/** Runs of copies in the same place: "Copies 1–3 · Printed on P-AS4SF". */
function groupCopies(copies: CopyView[]) {
  const runs: Array<{ from: number; to: number; copy: CopyView }> = [];
  copies.forEach((copy, i) => {
    const prev = runs[runs.length - 1];
    if (prev && prev.copy.state === copy.state && prev.copy.plate?.code === copy.plate?.code) prev.to = i + 1;
    else runs.push({ from: i + 1, to: i + 1, copy });
  });
  return runs;
}

function Copies({ copies }: { copies: CopyView[] }) {
  if (copies.length === 0) return null;
  return (
    <div>
      <div className="mb-1.5 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">Where each copy is</div>
      <ul className="divide-y divide-rule/70 border-y border-rule/70">
        {groupCopies(copies).map(({ from, to, copy }) => {
          const look = COPY_LOOK[copy.state];
          return (
            <li key={from} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[0.9rem]">
              <span className="tnum w-[5.5rem] flex-none text-quiet">{from === to ? `Copy ${from}` : `Copies ${from}–${to}`}</span>
              <span className={`px inline-flex h-6 items-center gap-1.5 px-2 text-[0.8rem] font-semibold [--px-c:transparent] ${look.tone}`}>
                <PixelIcon name={look.icon} size={12} />
                {look.word}
              </span>
              {copy.plate && (
                <span className="flex items-center gap-1.5 text-quiet">
                  {copy.state === "planned" ? "" : "on"} <PlateLink code={copy.plate.code} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PlateLink({ code }: { code: string }) {
  return (
    <Link to={`/plates/${code}`} className="font-mono text-[0.82rem] font-medium text-link underline-offset-2 hover:underline">
      {code}
    </Link>
  );
}

/* ---------- what an admin can do ---------- */

function Actions({ job, onSendBack }: { job: JobView; onSendBack: (job: SendBackTarget) => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const update = useUpdateJob();
  const [doing, setDoing] = useState<"done" | "active" | null>(null);
  useEffect(() => setDoing(null), [job.code]);

  const setState = (state: "done" | "active") => {
    setDoing(state);
    update.mutate(
      { code: job.code, state },
      {
        onSuccess: () => {
          if (state === "done") {
            cheerBuddy();
            toast.say(`${job.code} is marked done.`);
          } else if (job.state === "review") {
            cheerBuddy();
            toast.say(`${job.code} is approved and in the queue.`);
          } else toast.say(`${job.code} is back in the queue.`);
        },
        onError: (e) => {
          sadBuddy();
          toast.oops(e);
        },
        onSettled: () => setDoing(null),
      },
    );
  };

  if (job.state === "review") {
    const lock = sendBackLock(job);
    const out = job.parts.filter((p) => p.rejected).length;
    return (
      <>
        {lock ? null : (
          <Button kind="danger" icon="back" onClick={() => onSendBack({ code: job.code, title: job.title, owner: job.owner.name })}>
            Send back
          </Button>
        )}
        <span className="mr-auto text-[0.86rem] text-quiet">{out > 0 ? `${plural(out, "file")} rejected, left out.` : ""}</span>
        <Button kind="main" size="l" icon="check" onClick={() => setState("active")} busy={doing === "active" && "Approving"}>
          {out > 0 ? `Approve the other ${plural(job.parts.length - out, "file")}` : "Approve"}
        </Button>
      </>
    );
  }

  if (job.state === "rejected") {
    return <span className="mr-auto text-[0.86rem] text-quiet">Every file was rejected. Put one back to review it again.</span>;
  }

  if (job.state !== "active") {
    return (
      <>
        <span className="mr-auto text-[0.86rem] text-quiet">{job.state === "done" ? "Marked done." : job.state === "withdrawn" ? "Withdrawn by its owner." : "Waiting for the owner to fix it."}</span>
        <Button icon="undo" onClick={() => setState("active")} busy={doing === "active" && "Moving"}>
          Back to the queue
        </Button>
      </>
    );
  }

  const lock = sendBackLock(job);
  const waiting = job.parts.filter((p) => canPlate(job, p));
  return (
    <>
      {lock ? (
        <Tip text={lock}>
          <span className="inline-flex" tabIndex={0} aria-label={`Send back: ${lock}`}>
            <Button kind="danger" icon="back" disabled tabIndex={-1}>
              Send back
            </Button>
          </span>
        </Tip>
      ) : (
        <Button kind="danger" icon="back" onClick={() => onSendBack({ code: job.code, title: job.title, owner: job.owner.name })}>
          Send back
        </Button>
      )}
      {job.status !== "done" && (
        <Button icon="check" onClick={() => setState("done")} busy={doing === "done" && "Marking"}>
          Mark done
        </Button>
      )}
      {waiting.length > 0 && (
        <Button
          kind="main"
          icon="plate"
          onClick={() => navigate(`/plates/new?parts=${waiting.map((p) => p.code).join(",")}`)}
        >
          Add to plate
        </Button>
      )}
    </>
  );
}
