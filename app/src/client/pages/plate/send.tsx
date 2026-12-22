import { useState } from "react";

import { Button } from "@client/components/button";
import { Dialog } from "@client/components/dialog";
import { Swatch } from "@client/components/doodles";
import { Dropdown } from "@client/components/dropdown";
import { TickBox } from "@client/components/fields";
import { Fold } from "@client/components/fold";
import { useNotes } from "@client/components/toast";
import { useSendPlate } from "@client/lib/data";
import type { PlateDetail, PrinterView } from "@shared/api";
import { bestTray, trayWarning } from "@shared/tray-match";

import { DEVELOPER_MODE, isFree, slotName } from "../printers/words";

/** The last look before a plate goes to the printer: which spool, and go. */
export function SendDialog({ plate, printer, open, onClose }: { plate: PlateDetail; printer: PrinterView; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={`Print on the ${printer.name}`}>
      <Form plate={plate} printer={printer} onClose={onClose} />
    </Dialog>
  );
}

function Form({ plate, printer, onClose }: { plate: PlateDetail; printer: PrinterView; onClose: () => void }) {
  const { say, oops } = useNotes();
  const send = useSendPlate();
  // Null until someone picks: the best match stands, even as spools change.
  const [picked, setPicked] = useState<number | null>(null);
  const [bedLevelling, setBedLevelling] = useState(true);
  const [flowCali, setFlowCali] = useState(false);
  const [timelapse, setTimelapse] = useState(false);

  const trays = printer.live?.trays ?? [];
  const best = bestTray(trays, plate.filament, plate.colourHex);
  const tray = trays.find((t) => t.index === picked) ?? best;
  const warning = !tray && trays.length ? `No ${plate.filament} is loaded. Load some, or pick a spool anyway.` : trayWarning(tray, plate.filament, plate.colourHex);
  const locked = printer.live?.commandsAllowed === false;
  const free = isFree(printer.live);

  // A promise, not mutate's callbacks: this form is gone as soon as the plate
  // turns to "sending", and a failed upload still has to be told.
  const start = () =>
    send.mutateAsync({ id: plate.id, amsTray: tray?.index ?? null, bedLevelling, flowCali, timelapse }).then(() => {
      say(`${plate.ref} is on its way to the ${printer.name}.`);
      onClose();
    }, oops);

  return (
    <div className="flex flex-col gap-5">
      <p className="flex items-center gap-2.5 text-[1.12rem] font-bold">
        <Swatch colour={plate.colourHex} />
        Needs {plate.colourName.toLowerCase()} {plate.filament}
      </p>
      {trays.length > 0 ? (
        <Dropdown
          label="Print from"
          placeholder="Pick a spool"
          value={tray ? String(tray.index) : null}
          onChange={(v) => setPicked(Number(v))}
          options={trays.map((t) => ({
            value: String(t.index),
            label: t.type ? `${t.type} in ${slotName(t, trays)}` : `Nothing in ${slotName(t, trays)}`,
            hint: t.remain != null ? `${t.remain}% left` : undefined,
            picture: <Swatch colour={t.colour} />,
            disabled: !t.type,
          }))}
          hint={warning ? <span className="font-bold text-oops">{warning}</span> : undefined}
        />
      ) : (
        <p>It prints from the spool on the outside of the printer.</p>
      )}
      <Fold label="More settings">
        <div className="flex flex-col">
          <TickBox label="Level the bed first" checked={bedLevelling} onChange={setBedLevelling} />
          <TickBox label="Test the filament flow first" checked={flowCali} onChange={setFlowCali} />
          <TickBox label="Record a timelapse" checked={timelapse} onChange={setTimelapse} />
        </div>
      </Fold>
      {locked ? (
        <p className="font-bold text-oops">{DEVELOPER_MODE}</p>
      ) : !free ? (
        <p className="font-bold text-oops">The {printer.name} is busy right now. Wait for it to finish.</p>
      ) : (
        <p>Check that the bed is empty and a USB stick is in the printer.</p>
      )}
      <Button
        kind="main"
        size="l"
        icon="plane"
        className="self-start"
        disabled={locked || !free || (trays.length > 0 && !tray)}
        busy={send.isPending && "Sending"}
        onClick={() => void start()}
      >
        Start printing
      </Button>
    </div>
  );
}
