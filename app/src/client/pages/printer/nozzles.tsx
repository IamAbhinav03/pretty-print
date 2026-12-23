import { useState } from "react";

import { useCatalogue, useMe, useUpdatePrinter } from "@client/lib/api";
import { Tag } from "@client/ui/badge";
import { Button, IconButton } from "@client/ui/button";
import { Checkbox } from "@client/ui/checkbox";
import { Dialog } from "@client/ui/overlay";
import { useToast } from "@client/ui/toast";
import type { PrinterView } from "@shared/api";
import { sameSize } from "@shared/nozzle-sizes";
import { mm } from "@shared/nozzles";

const Heading = ({ children }: { children: string }) => <h3 className="m-0 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">{children}</h3>;

/**
 * The nozzle sizes on hand, laid out like the profile sections: the sizes as a list, and a gear that opens a
 * picker. A printer that says its own nozzle (a Bambu, a U1) just shows it, with no gear.
 */
export function NozzleSection({ printer }: { printer: PrinterView }) {
  const me = useMe();
  const [picking, setPicking] = useState(false);
  if (me.data?.role !== "admin") return null;
  const sizes = [...printer.nozzles].sort((a, b) => Number(a) - Number(b));
  const own = printer.reportsNozzle;

  return (
    <section aria-label="Nozzles" className="flex flex-col gap-3 border-t border-rule pt-4">
      <div className="flex items-center justify-between gap-3">
        <Heading>Nozzles</Heading>
        {!own && <IconButton icon="gear" label="Choose nozzle sizes" onClick={() => setPicking(true)} />}
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {(own ? [printer.nozzle] : sizes).map((size) => (
          <li key={size} className="px px-card flex items-center gap-2 px-3 py-1.5">
            <span className="font-mono text-[0.92rem]">{mm(size)}</span>
            {own ? <Tag>Reported</Tag> : sameSize(size, printer.nozzle) && <Tag>Default</Tag>}
          </li>
        ))}
      </ul>
      {!own && <NozzlePicker printer={printer} open={picking} onClose={() => setPicking(false)} />}
    </section>
  );
}

/** Tick the sizes on hand, from those the slicer has a profile for. At least one stays ticked. */
function NozzlePicker({ printer, open, onClose }: { printer: PrinterView; open: boolean; onClose: () => void }) {
  const catalogue = useCatalogue();
  const update = useUpdatePrinter();
  const toast = useToast();
  const [picked, setPicked] = useState<string[] | null>(null);
  const chosen = picked ?? printer.nozzles;
  const model = catalogue.data?.find((m) => m.engine === printer.engine && m.model === printer.model);
  const offered = (model?.nozzles ?? []).map((n) => n.nozzle).sort((a, b) => Number(a) - Number(b));
  const changed = chosen.length !== printer.nozzles.length || chosen.some((s) => !printer.nozzles.some((n) => sameSize(n, s)));

  const close = () => {
    if (update.isPending) return;
    setPicked(null);
    onClose();
  };
  const save = () =>
    update.mutate(
      { code: printer.code, nozzles: chosen },
      {
        onSuccess: (after) => {
          toast.say(after.nozzle !== printer.nozzle ? `Nozzles saved. The ${printer.name} now starts on ${mm(after.nozzle)}.` : "Nozzles saved.");
          setPicked(null);
          onClose();
        },
        onError: (error) => toast.oops(error),
      },
    );

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Nozzle sizes"
      footer={
        <>
          <Button onClick={close} disabled={update.isPending}>
            Cancel
          </Button>
          <Button kind="main" icon="check" disabled={!changed} busy={update.isPending && "Saving"} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      {catalogue.isPending ? (
        <p className="m-0 text-[0.9rem] text-quiet">Loading the sizes…</p>
      ) : offered.length === 0 ? (
        <p className="m-0 text-[0.9rem] text-quiet">The slicer has no nozzle sizes for the {printer.model}.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {offered.map((size) => {
            const on = chosen.some((s) => sameSize(s, size));
            const last = on && chosen.length === 1;
            const flip = () => !last && !update.isPending && setPicked(on ? chosen.filter((s) => !sameSize(s, size)) : [...chosen, size]);
            return (
              <li key={size}>
                {/* The whole row toggles; the tick box is the keyboard's way in. */}
                <div onClick={flip} className={`swipe flex items-center gap-2.5 px-2.5 py-2 ${last ? "cursor-not-allowed" : "cursor-pointer"}`}>
                  <Checkbox checked={on} disabled={last || update.isPending} label={mm(size)} onChange={flip} />
                  <span className="flex-1 font-mono text-[0.92rem]">{mm(size)}</span>
                  {sameSize(size, printer.nozzle) && <Tag>Default</Tag>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
