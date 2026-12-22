import { useEffect, useState, type ReactNode } from "react";

import { useSendPlate } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { Checkbox } from "@client/ui/checkbox";
import { cheerBuddy, sadBuddy } from "@client/ui/creature";
import { Dialog } from "@client/ui/overlay";
import { FilamentChip } from "@client/ui/part-thumb";
import { PixelIcon } from "@client/ui/pixel/icons";
import { Select, Swatch } from "@client/ui/select";
import { useToast } from "@client/ui/toast";
import type { PlateDetail, PrinterView } from "@shared/api";
import { bestTray, trayWarning } from "@shared/tray-match";

import { printerProblem, slotName } from "./words";

/**
 * The last look before a plate goes to its printer: which spool, a few
 * start-up checks, and go. The server has the final word (a demo plate was
 * never sliced, a printer may be away), and what it says shows here.
 */
export function SendDialog({ plate, printer, open, onClose }: { plate: PlateDetail; printer: PrinterView | undefined; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const send = useSendPlate();
  const name = plate.printer.name;
  // Null until someone picks: the best match stands, even as spools change.
  const [picked, setPicked] = useState<number | null>(null);
  const [bedLevelling, setBedLevelling] = useState(true);
  const [flowCali, setFlowCali] = useState(false);
  const [timelapse, setTimelapse] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPicked(null);
    send.reset();
  }, [open]);

  const live = printer?.live?.connection === "online" ? printer.live : null;
  const trays = live?.trays ?? [];
  const best = bestTray(trays, plate.filament, plate.colourHex);
  const tray = trays.find((t) => t.index === picked) ?? best;
  const warning = !tray && trays.length ? `No ${plate.filament} is loaded. Load some, or pick a spool anyway.` : trayWarning(tray, plate.filament, plate.colourHex);
  const problem = printerProblem(printer, name);

  const start = () =>
    // A promise, not mutate's callbacks: once the plate turns to "sending" this dialog goes away.
    send.mutateAsync({ code: plate.code, amsTray: tray?.index ?? null, bedLevelling, flowCali, timelapse }).then(
      () => {
        cheerBuddy();
        toast.say(`${plate.code} is on its way to the ${name}.`);
        onClose();
      },
      (error: unknown) => {
        sadBuddy();
        toast.oops(error);
      },
    );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Send to the ${name}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button kind="main" icon="send" busy={send.isPending && "Sending"} onClick={() => void start()}>
            Start printing
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="flex flex-wrap items-center gap-2 text-quiet">
          <span className="font-mono text-[0.9rem] text-text">{plate.code}</span>
          needs
          <FilamentChip material={plate.filament} colourName={plate.colourName} colourHex={plate.colourHex} />
        </p>

        {trays.length > 0 ? (
          <Select
            label="Print from"
            placeholder="Pick a spool"
            value={tray ? String(tray.index) : null}
            onChange={(v) => setPicked(Number(v))}
            options={trays.map((t) => ({
              value: String(t.index),
              label: t.type ? `${t.type} in ${slotName(t, trays)}` : `Nothing in ${slotName(t, trays)}`,
              hint: t.remain != null ? `${t.remain}% left` : undefined,
              lead: <Swatch hex={t.colour} />,
              disabled: !t.type,
            }))}
            hint={warning ? <span className="font-semibold text-back-deep">{warning}</span> : undefined}
          />
        ) : (
          live && <p className="text-[0.92rem] text-quiet">It prints from the spool on the outside of the printer.</p>
        )}

        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <legend className="mb-2 text-[0.86rem] font-semibold">Before it starts</legend>
          <Checkbox checked={bedLevelling} onChange={setBedLevelling} label="Level the bed first" showLabel />
          <Checkbox checked={flowCali} onChange={setFlowCali} label="Test the filament flow first" showLabel />
          <Checkbox checked={timelapse} onChange={setTimelapse} label="Record a timelapse" showLabel />
        </fieldset>

        {send.error ? (
          <Notice tone="back" title="It was not sent">
            {send.error.message}
          </Notice>
        ) : problem ? (
          <Notice tone="run">{problem}</Notice>
        ) : (
          <p className="text-[0.92rem] text-quiet">Check that the bed is empty before you start.</p>
        )}
      </div>
    </Dialog>
  );
}

/** A boxed line that needs reading: amber for a heads-up, red for what went wrong. */
export function Notice({ tone, title, children }: { tone: "run" | "back"; title?: string; children: ReactNode }) {
  const look = tone === "back" ? "bg-back-wash text-back-deep [--px-c:var(--color-back)]" : "bg-run-wash text-run-deep [--px-c:color-mix(in_srgb,var(--color-part)_50%,var(--color-run-wash))]";
  return (
    <div role={tone === "back" ? "alert" : undefined} className={`px flex gap-2.5 p-3 text-[0.9rem] leading-snug ${look}`}>
      <PixelIcon name="warning" size={18} className="mt-px flex-none" />
      <div className="min-w-0">
        {title && <div className="font-semibold">{title}</div>}
        <div className={title ? "text-text/80" : ""}>{children}</div>
      </div>
    </div>
  );
}
