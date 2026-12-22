import { useEffect, useState } from "react";

import { RequestError, usePlateStatus } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { sadBuddy } from "@client/ui/creature";
import { TextArea } from "@client/ui/fields";
import { Dialog } from "@client/ui/overlay";
import { Select } from "@client/ui/select";
import { useToast } from "@client/ui/toast";

/*
 * Mark a plate as failed after the printer said it finished: a printer
 * error, spaghetti, a part that came loose. Its copies go back to the
 * queue. With several plates to choose from, the admin says which one.
 */

export type FailablePlate = { code: string; name?: string };

export function FailPlateDialog({ plates, open, onClose }: { plates: FailablePlate[]; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const change = usePlateStatus();
  const [picked, setPicked] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const first = plates[0]?.code ?? null;
  const code = plates.some((p) => p.code === picked) ? picked : first;

  useEffect(() => {
    if (open) {
      setPicked(null);
      setReason("");
      setError(null);
    }
  }, [open]);

  function fail() {
    if (!code || change.isPending) return;
    const why = reason.trim();
    change.mutate(
      { code, status: "failed", ...(why ? { reason: why } : {}) },
      {
        onSuccess: () => {
          sadBuddy();
          toast.say(`${code} is marked failed. Its copies are back in the queue.`);
          onClose();
        },
        onError: (e) => (e instanceof RequestError && e.fields?.reason ? setError(e.fields.reason) : toast.oops(e)),
      },
    );
  }

  return (
    <Dialog
      open={open}
      onClose={() => !change.isPending && onClose()}
      title={
        <>
          Mark <span className="font-mono">{code}</span> as failed?
        </>
      }
      footer={
        <>
          <Button onClick={onClose} disabled={change.isPending}>
            Cancel
          </Button>
          <Button kind="danger" icon="x" onClick={fail} busy={change.isPending && "Marking"}>
            Mark failed
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          fail();
        }}
      >
        {plates.length > 1 && (
          <Select
            label="Which plate failed?"
            value={code}
            onChange={setPicked}
            options={plates.map((p) => ({ value: p.code, label: p.name ? `${p.code} · ${p.name}` : p.code }))}
          />
        )}
        <p className="m-0 text-[0.94rem]">Its copies go back to the queue to be printed again. Copies of other prints on the same plate go back too.</p>
        <TextArea
          label="What went wrong?"
          optional
          autoFocus
          rows={3}
          maxLength={300}
          value={reason}
          error={error}
          placeholder="Spaghetti, a clogged nozzle, it came off the bed…"
          onChange={(e) => {
            setReason(e.target.value);
            setError(null);
          }}
        />
      </form>
    </Dialog>
  );
}
