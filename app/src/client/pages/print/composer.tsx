import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { RequestError, useCreateJob } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { cheerBuddy, sadBuddy } from "@client/ui/creature";
import { TextArea, TextField } from "@client/ui/fields";
import { PixelIcon } from "@client/ui/pixel/icons";
import { Card } from "@client/ui/surface";
import { useToast } from "@client/ui/toast";
import type { JobView } from "@shared/api";
import { colourOf } from "@shared/filaments";
import { formatGrams, placeInLine } from "@shared/format";

import { DropZone, useWindowDrop } from "./drop-zone";
import { PartRow } from "./part-row";
import { keepPicture } from "./use-picture";
import { useParts, type Draft } from "./use-parts";
import { nameFrom, plural } from "./words";

/** Why it cannot be sent yet, in one line. Null when it can. */
function whyNot(drafts: Draft[], title: string): string | null {
  if (drafts.length === 0) return "Add a file to start.";
  const failed = drafts.find((d) => d.failed);
  if (failed) return `${failed.file.name} did not upload. Try again or remove it.`;
  if (!title.trim()) return "Give the print a name.";
  const noMaterial = drafts.find((d) => !d.material);
  if (noMaterial) return drafts.length === 1 ? "Pick a material." : `Pick a material for ${noMaterial.file.name}.`;
  const noColour = drafts.find((d) => !colourOf(d.material, d.colourName));
  if (noColour) return drafts.length === 1 ? "Pick a colour." : `Pick a colour for ${noColour.file.name}.`;
  const going = drafts.filter((d) => !d.upload).length;
  if (going) return going === 1 ? "Waiting for the upload to finish." : `Waiting for ${going} uploads to finish.`;
  return null;
}

/** The left column: a new print made of one or more files. */
export function Composer({ onSent }: { onSent: (job: JobView) => void }) {
  const toast = useToast();
  const client = useQueryClient();
  const create = useCreateJob();
  const { drafts, add, change, remove, retry, clear } = useParts();

  const [typed, setTyped] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [dropError, setDropError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);

  const title = typed ?? nameFrom(drafts[0]?.file.name ?? "");
  const sending = create.isPending;
  const reason = whyNot(drafts, title);

  const take = (files: File[]) => {
    if (sending) return;
    setDropError(add(files));
  };
  const over = useWindowDrop(take);

  const copies = drafts.reduce((n, d) => n + d.quantity, 0);
  const weighed = drafts.every((d) => d.weight?.material === d.material && d.weight.grams != null);
  const grams = drafts.reduce((g, d) => g + (d.weight?.grams ?? 0) * d.quantity, 0);

  async function send() {
    if (reason || sending) return;
    const sent = drafts;
    try {
      const job = await create.mutateAsync({
        title: title.trim(),
        note: note.trim(),
        parts: sent.map((d) => ({
          upload: d.upload!,
          quantity: d.quantity,
          material: d.material!,
          colourName: d.colourName!,
          size: d.weight?.size ?? d.size,
          grams: d.weight?.material === d.material ? d.weight.grams : null,
        })),
      });
      cheerBuddy();
      toast.say(job.place ? `${job.code} is in the queue. It's ${placeInLine(job.place).toLowerCase()}.` : `${job.code} is in the queue.`);
      clear();
      setTyped(null);
      setNote("");
      setTitleError(null);
      setDropError(null);
      onSent(job);
      // Draw each part in its colour from the file still on this computer, then let go of it.
      void Promise.all(
        job.parts.map((part, i) => {
          const d = sent[i];
          return d ? keepPicture(part.id, d.url, d.format, part.colourHex).finally(() => URL.revokeObjectURL(d.url)) : null;
        }),
      ).then(() => client.invalidateQueries({ queryKey: ["jobs"] }));
    } catch (error) {
      sadBuddy();
      toast.oops(error);
      if (error instanceof RequestError) {
        if (error.fields.title) setTitleError(error.fields.title);
        for (const [field, message] of Object.entries(error.fields)) {
          const at = /^parts\.(\d+)\./.exec(field);
          const d = at ? sent[Number(at[1])] : undefined;
          if (d) change(d.key, { problem: message });
        }
      }
    }
  }

  return (
    <Card as="section" aria-labelledby="new-print" className="p-5 sm:p-6">
      <h2 id="new-print" className="mb-1 text-[1.15rem] font-bold">
        New print
      </h2>
      <p className="mb-5 text-[0.92rem] text-quiet">Add your files, say how many and what colour, and send it to the queue.</p>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <fieldset disabled={sending} className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
          <TextField
            label="Print name"
            value={title}
            maxLength={120}
            placeholder={drafts.length ? "What should we call it?" : "Named after your first file"}
            error={titleError}
            onChange={(e) => {
              setTyped(e.target.value);
              setTitleError(null);
            }}
          />
          <TextArea label="Note for the admins" optional rows={2} maxLength={2000} value={note} placeholder="What is it for? Anything to watch out for?" onChange={(e) => setNote(e.target.value)} />
          <DropZone over={over} compact={drafts.length > 0} disabled={sending} error={dropError} onFiles={take} />

          {drafts.length > 0 && (
            <div>
              <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-rule pb-2">
                <h3 className="text-[0.86rem] font-semibold">Parts</h3>
                <span className="tnum text-[0.84rem] text-quiet">
                  {plural(drafts.length, "file")} · {plural(copies, "copy", "copies")}
                </span>
              </div>
              <ul className="m-0 flex list-none flex-col divide-y divide-rule/70 p-0">
                {drafts.map((d) => (
                  <PartRow key={d.key} draft={d} locked={sending} onChange={(next) => change(d.key, next)} onRemove={() => remove(d.key)} onRetry={() => retry(d.key)} />
                ))}
              </ul>
            </div>
          )}

        </fieldset>

        <div className="mt-6 flex flex-col gap-3 border-t border-rule pt-5">
          {drafts.length > 0 && (
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[0.88rem] text-quiet">
              <span>
                {plural(drafts.length, "part")}, {plural(copies, "copy", "copies")} in all
              </span>
              {grams > 0 && (
                <span>
                  {weighed ? "About" : "At least"} <span className="font-mono font-semibold text-text">{formatGrams(grams)}</span> of filament
                </span>
              )}
            </div>
          )}
          <Button type="submit" kind="main" size="l" icon="send" wide disabled={Boolean(reason)} busy={sending && "Sending"} aria-describedby="send-why">
            Send to queue
          </Button>
          <p id="send-why" aria-live="polite" className={`flex min-h-5 items-center justify-center gap-1.5 text-center text-[0.86rem] ${reason ? "text-quiet" : "text-done-deep"}`}>
            {reason ? (
              <>
                <PixelIcon name="info" size={12} className="flex-none" />
                {reason}
              </>
            ) : sending ? null : (
              <>
                <PixelIcon name="check" size={12} className="flex-none" />
                Ready to send.
              </>
            )}
          </p>
        </div>
      </form>
    </Card>
  );
}
