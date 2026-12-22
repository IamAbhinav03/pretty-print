import { useState } from "react";

import { Button } from "@client/components/button";
import { Dialog } from "@client/components/dialog";
import { NoteBox } from "@client/components/fields";
import { JobSticker } from "@client/components/status-sticker";
import { useNotes } from "@client/components/toast";
import { RequestError, useJobStatus } from "@client/lib/data";
import type { PlateItemView } from "@shared/api";
import type { SettableJobStatus } from "@shared/status";

/** What is on the plate. Each print keeps its own status, changed from its sticker. */
export function Prints({ items }: { items: PlateItemView[] }) {
  const { oops } = useNotes();
  const change = useJobStatus();
  const [returning, setReturning] = useState<PlateItemView | null>(null);

  const pick = (item: PlateItemView, status: SettableJobStatus) => {
    if (status === "rejected") setReturning(item);
    else change.mutate({ id: item.jobId, status }, { onError: oops });
  };

  return (
    <>
      <ul className="m-0 list-none p-0">
        {items.map((item) => (
          <li key={item.jobId} className="flex flex-col gap-2 border-0 border-b-2 border-dashed border-ink/20 py-4 last:border-b-0 last:pb-0">
            <p className="flex items-baseline justify-between gap-4 text-[1.25rem] font-extrabold leading-tight">
              <span className="min-w-0 [overflow-wrap:anywhere]">{item.title}</span>
              {item.copies > 1 && <span className="shout flex-none text-[1.25em]">×{item.copies}</span>}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p className="min-w-0 text-pencil">
                For {item.owner}
                {item.copies < item.quantity && `, who asked for ${item.quantity}`}
              </p>
              <JobSticker status={item.status} size="s" seed={item.ref} busy={change.isPending && change.variables.id === item.jobId} onChange={(status) => pick(item, status)} />
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={returning !== null} onClose={() => setReturning(null)} title={`Send back ${returning?.title ?? ""}?`}>
        {returning && <SendBack item={returning} onClose={() => setReturning(null)} />}
      </Dialog>
    </>
  );
}

function SendBack({ item, onClose }: { item: PlateItemView; onClose: () => void }) {
  const { say, oops } = useNotes();
  const change = useJobStatus();
  const [note, setNote] = useState("");
  const wrong = change.error instanceof RequestError ? change.error.fields.remarks : undefined;
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        change.mutate(
          { id: item.jobId, status: "rejected", remarks: note },
          {
            onSuccess: () => {
              say(`Sent back to ${item.owner}.`);
              onClose();
            },
            onError: (error) => {
              if (!(error instanceof RequestError && error.fields.remarks)) oops(error);
            },
          },
        );
      }}
    >
      <NoteBox label="What needs fixing?" value={note} onChange={setNote} error={wrong} hint={`${item.owner} will read this.`} autoFocus />
      <Button type="submit" kind="main" icon="uturn" busy={change.isPending && "Sending back"} className="self-start">
        Send it back
      </Button>
    </form>
  );
}
