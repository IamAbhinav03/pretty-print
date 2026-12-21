"use client";

import { useId, useState, useTransition } from "react";

import { rejectJobs } from "@/app/actions/queue";
import { Button, Field, Modal, Textarea, useToast } from "@/components/ui";

/** Reasons that come up again and again; a click adds the line, the admin edits from there. */
const COMMON = [
  { label: "Walls too thin", text: "Walls are thinner than the nozzle can print — thicken them to at least 1.2 mm." },
  { label: "Too big", text: "Too big for our printers. Split it into parts that fit on the bed." },
  { label: "Broken mesh", text: "The mesh has holes or flipped faces. Re-export it as a closed solid." },
  { label: "Support everywhere", text: "It would need supports everywhere. Re-orient or split it so flat faces sit on the bed." },
  { label: "Details too fine", text: "Details finer than 0.4 mm will not print. Scale it up or simplify them." },
];

/**
 * Remarks are required: the member sees them on their ticket and needs to
 * know what to fix. Works for one print or a batch.
 */
export function RejectDialog({
  open,
  onClose,
  jobs,
  onRejected,
}: {
  open: boolean;
  onClose: () => void;
  jobs: Array<{ id: number; title: string }>;
  onRejected?: (count: number) => void;
}) {
  const { toast } = useToast();
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = useId();

  const add = (line: string) => setRemarks((r) => (r.trim() ? `${r.trim()}\n${line}` : line));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await rejectJobs({ ids: jobs.map((j) => j.id), remarks });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast(result.count === 1 ? "Sent back with your remarks." : `${result.count} prints sent back with your remarks.`, {
        tone: "warn",
      });
      setRemarks("");
      onRejected?.(result.count);
      onClose();
    });
  }

  const label = jobs.length === 1 ? `“${jobs[0]!.title}”` : `${jobs.length} prints`;

  return (
    <Modal open={open} onClose={onClose} title={`Send back ${label}`} size="md">
      <form id={id} onSubmit={submit} className="flex flex-col gap-[16px]">
        <p className="m-0 text-[15px] leading-[1.5] text-ink-2">
          {jobs.length === 1 ? "It leaves the queue." : "They leave the queue."} The member still sees the model and
          these remarks, so say what to change.
        </p>
        <div className="flex flex-wrap gap-[6px]" aria-label="Common reasons">
          {COMMON.map(({ label, text }) => (
            <button
              key={label}
              type="button"
              title={text}
              onClick={() => add(text)}
              className="rounded-chip border-2 border-ink bg-cream-2 px-[10px] py-[3px] text-left text-[13px] leading-snug text-ink hover:bg-sun"
            >
              + {label}
            </button>
          ))}
        </div>
        <Field label="Remarks for the member" htmlFor={`${id}-remarks`} error={error ?? undefined}>
          <Textarea
            id={`${id}-remarks`}
            rows={5}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="What is wrong, and what would make it printable?"
            maxLength={2000}
            required
            autoFocus
          />
        </Field>
        <div className="flex flex-wrap justify-end gap-[10px]">
          <Button variant="quiet" onClick={onClose} disabled={pending}>
            Keep in queue
          </Button>
          <Button type="submit" disabled={pending || remarks.trim().length < 4}>
            {pending ? "Sending back…" : "Send back"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
