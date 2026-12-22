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
 * Nothing goes back without a word about why. One note for one print, or
 * the same note for every print picked in the table.
 */

export type SendBackTarget = { code: string; title: string; owner: string };

export function SendBackDialog({ jobs, onClose, onSent }: { jobs: SendBackTarget[] | null; onClose: () => void; onSent?: (codes: string[]) => void }) {
  const toast = useToast();
  const update = useUpdateJob();
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const open = Boolean(jobs?.length);
  // Keep the last list while the box animates away.
  const last = useRef<SendBackTarget[]>([]);
  if (jobs?.length) last.current = jobs;
  const list = last.current;
  const one = list.length === 1 ? list[0]! : null;

  useEffect(() => {
    if (open) {
      setRemarks("");
      setError(null);
    }
  }, [open]);

  async function send() {
    if (remarks.trim().length < 4) {
      setError("Say what needs fixing. It is all they will see.");
      return;
    }
    setBusy(true);
    const sent: string[] = [];
    const failed: Array<[string, unknown]> = [];
    for (const job of list) {
      try {
        await update.mutateAsync({ code: job.code, state: "sent_back", remarks: remarks.trim() });
        sent.push(job.code);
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
    if (sent.length) {
      toast.say(one ? `${one.code} went back to ${one.owner}.` : `${plural(sent.length, "print")} went back to their owners.`);
      onSent?.(sent);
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
      title={one ? `Send back ${one.title}?` : `Send back ${plural(list.length, "print")}?`}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Keep {one ? "it" : "them"}
          </Button>
          <Button kind="danger" icon="back" onClick={() => void send()} busy={busy && "Sending back"}>
            Send back
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <p className="text-quiet">
          {one ? (
            <>
              Say what needs fixing. <b className="text-text">{one.owner}</b> sees this note, and the print leaves the queue until they change it.
            </>
          ) : (
            <>The whole of each print goes back, and every owner sees the same note.</>
          )}
        </p>
        {!one && (
          <ul className="flex max-h-[9.5rem] flex-col gap-1 overflow-y-auto bg-well px-3 py-2 text-[0.88rem]">
            {list.map((j) => (
              <li key={j.code} className="flex min-w-0 items-center gap-2">
                <IdChip code={j.code} copy={false} />
                <span className="truncate font-semibold">{j.title}</span>
                <span className="ml-auto flex-none text-quiet">{j.owner}</span>
              </li>
            ))}
          </ul>
        )}
        <TextArea
          label="What needs fixing"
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
      </form>
    </Dialog>
  );
}
