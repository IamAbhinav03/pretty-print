import { useState } from "react";

import { Button } from "@client/components/button";
import { Dialog } from "@client/components/dialog";
import { NoteBox } from "@client/components/fields";
import { useLoopy } from "@client/components/toast";
import { RequestError, useJobStatus } from "@client/lib/data";
import type { JobView } from "@shared/api";

/** Nothing goes back without a word about why. */
export function SendBackDialog({ job, onClose }: { job: JobView | null; onClose: () => void }) {
  return (
    <Dialog open={job !== null} onClose={onClose} title={job ? `Send back ${job.title}?` : ""}>
      {job && <Form key={job.id} job={job} onClose={onClose} />}
    </Dialog>
  );
}

function Form({ job, onClose }: { job: JobView; onClose: () => void }) {
  const { say, oops } = useLoopy();
  const change = useJobStatus();
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        change.mutate(
          { id: job.id, status: "rejected", remarks },
          {
            onSuccess: () => {
              say(`${job.title} went back to ${job.owner.name}.`, "happy");
              onClose();
            },
            onError: (e) => (e instanceof RequestError && e.fields.remarks ? setError(e.fields.remarks) : oops(e)),
          },
        );
      }}
    >
      <NoteBox
        label="What needs fixing?"
        autoFocus
        rows={4}
        maxLength={2000}
        value={remarks}
        error={error}
        hint={`${job.owner.name} will see this note.`}
        onChange={(v) => {
          setRemarks(v);
          setError(null);
        }}
      />
      <Button type="submit" kind="main" icon="uturn" busy={change.isPending && "Sending it back"}>
        Send it back
      </Button>
    </form>
  );
}
