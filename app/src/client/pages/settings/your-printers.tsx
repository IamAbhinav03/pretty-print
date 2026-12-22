import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import { useRemovePrinter, useUpdatePrinter } from "@client/lib/api";
import { IdChip } from "@client/ui/badge";
import { Button, IconButton } from "@client/ui/button";
import { TextField } from "@client/ui/fields";
import { Dialog } from "@client/ui/overlay";
import { EmptyState } from "@client/ui/scene";
import { Card, Skeleton } from "@client/ui/surface";
import { useToast } from "@client/ui/toast";
import type { PrinterView } from "@shared/api";
import { PRINTER_NAME_MAX } from "@shared/printer-name";
import type { Accent } from "@shared/printer-look";

import { ArtFloor, PrinterArt } from "../printers/art";
import { AccentPicker } from "./accent-picker";

/** The printers the makerspace has, each with its colour, its name and a way to remove it. */
export function YourPrinters({ printers, loading, error, onRetry }: { printers: PrinterView[] | undefined; loading: boolean; error: Error | null; onRetry: () => void }) {
  return (
    <section aria-labelledby="your-printers" className="mb-12">
      <h3 id="your-printers" className="m-0 mb-4 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">
        Your printers
      </h3>
      {loading ? (
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3" aria-busy>
          {[0, 1].map((i) => (
            <li key={i}>
              <Skeleton className="h-[220px]" />
            </li>
          ))}
        </ul>
      ) : error && !printers ? (
        <Card className="p-6">
          <EmptyState art="error" title="Could not get the printers" action={<Button icon="refresh" onClick={onRetry}>Try again</Button>}>
            {error.message}
          </EmptyState>
        </Card>
      ) : !printers || printers.length === 0 ? (
        <Card className="p-6">
          <EmptyState art="no-results" title="No printers yet" size="s">
            No printers yet. Add the ones your makerspace has below.
          </EmptyState>
        </Card>
      ) : (
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3">
          {printers.map((p) => (
            <li key={p.id} className="min-w-0">
              <PrinterRow printer={p} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PrinterRow({ printer }: { printer: PrinterView }) {
  const update = useUpdatePrinter();
  const toast = useToast();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(printer.name);
  const [removing, setRemoving] = useState(false);

  const pick = (accent: Accent) => {
    if (accent === printer.accent) return;
    update.mutate({ code: printer.code, accent }, { onError: (e) => toast.oops(e) });
  };
  const rename = (event: FormEvent) => {
    event.preventDefault();
    const next = name.trim();
    if (!next || next === printer.name) return setRenaming(false);
    update.mutate(
      { code: printer.code, name: next },
      {
        onSuccess: (saved) => {
          toast.say(`Now called ${saved.name}.`);
          setRenaming(false);
        },
        onError: (e) => toast.oops(e),
      },
    );
  };

  return (
    <Card as="article" className="flex h-full flex-col" aria-label={printer.name}>
      <div className="ground relative flex h-[172px] flex-none items-end justify-center overflow-hidden">
        <ArtFloor className="absolute inset-x-0 bottom-0 h-[16px] w-full" />
        <PrinterArt {...smallArt(printer)} className="relative mb-[14px] !h-[140px] !w-[181px] lg:!h-[140px] lg:!w-[181px]" />
      </div>
      <div className="flex flex-1 flex-col gap-3 border-t border-rule p-4">
        {renaming ? (
          <form onSubmit={rename} className="flex items-end gap-2">
            <TextField label="Name" hideLabel value={name} onChange={(e) => setName(e.target.value)} maxLength={PRINTER_NAME_MAX} autoFocus className="min-w-0 flex-1" />
            <Button type="submit" kind="main" icon="check" busy={update.isPending && "Saving"}>
              Save
            </Button>
            <IconButton icon="x" label="Cancel" onClick={() => (setRenaming(false), setName(printer.name))} />
          </form>
        ) : (
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h4 className="m-0 truncate font-hand text-[1.45rem] leading-none">
                <Link to={`/printers/${printer.code}`} className="text-text no-underline hover:text-link">
                  {printer.name}
                </Link>
              </h4>
              <p className="mb-0 mt-1.5 truncate text-[0.88rem] text-quiet">
                {printer.model} <span className="text-faint">·</span> {printer.brand} <span className="text-faint">·</span> {printer.nozzle} mm
              </p>
              <IdChip code={printer.code} className="mt-1.5" />
            </div>
            <IconButton icon="pencil" label={`Rename ${printer.name}`} size="s" onClick={() => setRenaming(true)} />
          </div>
        )}
        <AccentPicker value={printer.accent} onChange={pick} label={`Colour of ${printer.name}`} />
        <div className="mt-auto flex justify-end">
          <Button kind="ghost" size="s" icon="trash" className="text-back-deep" onClick={() => setRemoving(true)}>
            Remove
          </Button>
        </div>
      </div>
      <RemoveDialog printer={printer} open={removing} onClose={() => setRemoving(false)} />
    </Card>
  );
}

/** Idle and plugged in, small: how it looks in the list. */
const smallArt = (p: PrinterView) => ({ look: p.look, accent: p.accent, bed: p.bed, doing: "idle" as const, on: true, percent: 0, thread: null, slots: [null, null, null, null] });

function RemoveDialog({ printer, open, onClose }: { printer: PrinterView; open: boolean; onClose: () => void }) {
  const remove = useRemovePrinter();
  const toast = useToast();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Remove ${printer.name}?`}
      footer={
        <>
          <Button onClick={onClose} autoFocus>
            Keep it
          </Button>
          <Button
            kind="danger"
            icon="trash"
            busy={remove.isPending && "Removing"}
            onClick={() =>
              remove.mutate(printer.code, {
                onSuccess: (done) => {
                  toast.say("archived" in done ? `${printer.name} is archived: its plates still point at it.` : `${printer.name} removed.`);
                  onClose();
                },
                onError: (e) => toast.oops(e),
              })
            }
          >
            Remove
          </Button>
        </>
      }
    >
      <p className="m-0 text-[0.95rem] leading-snug text-quiet">Its old plates keep showing where they printed.</p>
    </Dialog>
  );
}
