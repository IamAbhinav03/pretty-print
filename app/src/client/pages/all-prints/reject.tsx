import { useEffect, useRef, useState } from "react";

import { RequestError, useUpdateJob } from "@client/lib/api";
import { IdChip } from "@client/ui/badge";
import { Button } from "@client/ui/button";
import { sadBuddy } from "@client/ui/creature";
import { TextArea } from "@client/ui/fields";
import { Dialog } from "@client/ui/overlay";
import { useToast } from "@client/ui/toast";

import { plural } from "./rules";

/*
 * Reject a whole print: it will not be printed. A reason is optional; if
 * given, its owner sees it. One reason for one print, or the same reason for
 * every print picked in the table.
 */

export type RejectTarget = { code: string; title: string; owner: string };

export function RejectDialog({ jobs, onClose, onRejected }: { jobs: RejectTarget[] | null; onClose: () => void; onRejected?: (codes: string[]) => void }) {
  const toast = useToast();
  const update = useUpdateJob();
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const open = Boolean(jobs?.length);
  // Keep the last list while the box animates away.
  const last = useRef<RejectTarget[]>([]);
  if (jobs?.length) last.current = jobs;
  const list = last.current;
  const one = list.length === 1 ? list[0]! : null;

  useEffect(() => {
    if (open) {
      setRemarks("");
      setError(null);
    }
  }, [open]);

  async function reject() {
    const why = remarks.trim();
    setBusy(true);
    const done: string[] = [];
    const failed: Array<[string, unknown]> = [];
    for (const job of list) {
      try {
        await update.mutateAsync({ code: job.code, state: "rejected", ...(why ? { remarks: why } : {}) });
        done.push(job.code);
      } catch (e) {
        if (one && e instanceof RequestError && e.fields.remarks) {
          setError(e.fields.remarks);
          setBusy(false);
          return;
        }
        failed.push([job.code, e]);
      }
    }
    setBusy(false);
    if (done.length) {
      sadBuddy();
      toast.say(done.length === 1 ? `${done[0]} is rejected.` : `${done.length} prints are rejected.`);
      onRejected?.(done);
    }
    if (failed.length) {
      sadBuddy();
      for (const [code, e] of failed.slice(0, 3)) toast.oops(list.length > 1 ? `${code}: ${e instanceof Error ? e.message : String(e)}` : e);
    }
    if (!failed.length) onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      title={one ? "Reject this print?" : `Reject ${plural(list.length, "print")}?`}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Keep {one ? "it" : "them"}
          </Button>
          <Button kind="danger" icon="x" onClick={() => void reject()} busy={busy && "Rejecting"}>
            {one ? "Reject print" : `Reject ${plural(list.length, "print")}`}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void reject();
        }}
      >
        <ul className="flex max-h-[9.5rem] flex-col gap-1 overflow-y-auto bg-well px-3 py-2 text-[0.88rem]">
          {list.map((j) => (
            <li key={j.code} className="flex min-w-0 items-center gap-2">
              <IdChip code={j.code} copy={false} />
              <span className="truncate font-semibold">{j.title}</span>
              <span className="ml-auto flex-none text-quiet">{j.owner}</span>
            </li>
          ))}
        </ul>
        <TextArea
          label="Why it can't be printed"
          optional
          hint={one ? <><b className="text-text">{one.owner}</b> sees it if you give one.</> : "If you give one, every owner sees the same reason."}
          autoFocus
          rows={4}
          maxLength={2000}
          value={remarks}
          error={error}
          placeholder="The walls are too thin to print. Make them at least 1.2 mm."
          onChange={(e) => {
            setRemarks(e.target.value);
            setError(null);
          }}
        />
        <p className="m-0 text-[0.88rem] text-quiet">{one ? "It will not be printed." : "None of these prints will be printed."}</p>
      </form>
    </Dialog>
  );
}
