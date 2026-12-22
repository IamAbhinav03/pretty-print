import { useState } from "react";

import { Button } from "@client/components/button";
import { Dialog } from "@client/components/dialog";
import { NoteBox } from "@client/components/fields";
import { JobPicture } from "@client/components/job-picture";
import { Sketch } from "@client/components/sketch";
import { useNotes } from "@client/components/toast";
import { RequestError, useJobStatus } from "@client/lib/data";
import { panelFor } from "@client/lib/panel";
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
  const { say, oops } = useNotes();
  const change = useJobStatus();
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        change.mutate(
          { id: job.id, status: "rejected", remarks },
          {
            onSuccess: () => {
              say(`${job.title} went back to ${job.owner.name}.`);
              onClose();
            },
            onError: (e) => (e instanceof RequestError && e.fields.remarks ? setError(e.fields.remarks) : oops(e)),
          },
        );
      }}
    >
      <Sketch seed={job.id} fill={panelFor(job.colourHex)} shadow={4} className="h-[150px] sm:h-[180px]">
        <JobPicture job={job} className="absolute inset-0 size-full p-3" />
      </Sketch>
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
      <Button type="submit" kind="main" size="l" icon="uturn" busy={change.isPending && "Sending it back"}>
        Send it back
      </Button>
    </form>
  );
}
