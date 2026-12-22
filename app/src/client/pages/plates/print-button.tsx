import { useImperativeHandle, useState, type ComponentProps, type RefObject } from "react";

import { useRetryPlate, useSlicePlate } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { cheerBuddy, sadBuddy } from "@client/ui/creature";
import { Tip } from "@client/ui/tabs";
import { useToast } from "@client/ui/toast";
import type { PlateView, PrinterView, SendInput } from "@shared/api";

import { usePrintAgainFlow } from "../plate/print-again";
import { SendDialog, SendOptionsDialog, sendFor, sliceAndSendWords } from "../plate/send";
import { cannotSend, printerProblem } from "../plate/words";
import { needsPrinter, printActionOf } from "./print-action";
import { ensurePrinterPicture } from "./printer-picture";

/** Pressing the button without pressing it: the card's right-click menu offers the same thing. */
type Press = RefObject<(() => void) | null>;
type Props = { plate: PlateView; printer: PrinterView | undefined; printersLoading: boolean; press?: Press };
type Each = { plate: PlateView; printer: PrinterView | undefined; blocked: string | null; press?: Press };

/** Why the button is greyed out (it needs a printer that is set up and answering), or null. */
export function printBlocked(plate: PlateView, printer: PrinterView | undefined, printersLoading: boolean): string | null {
  const action = printActionOf(plate);
  return action && needsPrinter(action) && !printersLoading ? cannotSend(printer, plate.printer.name) : null;
}

/**
 * A plate card's one print button (print-action.ts says which). Greyed out,
 * with the reason on hover, when the printer is not set up or not answering.
 */
export function PlatePrintButton({ plate, printer, printersLoading, press }: Props) {
  const action = printActionOf(plate);
  if (!action) return null;
  const blocked = printBlocked(plate, printer, printersLoading);
  switch (action) {
    case "send":
      return <Send plate={plate} printer={printer} blocked={blocked} press={press} />;
    case "slice-send":
      return <SliceAndSend plate={plate} printer={printer} blocked={blocked} press={press} />;
    case "retry":
      return <Retry plate={plate} press={press} />;
    case "again":
      return <Again plate={plate} press={press} />;
  }
}

/** A small button, or a greyed-out one with the reason it cannot be used. The dialog beside it stays put either way. */
function ActionButton({ blocked, children, icon, ...rest }: { blocked?: string | null; children: string } & ComponentProps<typeof Button>) {
  if (!blocked) {
    return (
      <Button size="s" icon={icon} {...rest}>
        {children}
      </Button>
    );
  }
  return (
    <Tip text={blocked}>
      <span className="inline-flex" tabIndex={0} aria-label={`${children}: ${blocked}`}>
        <Button size="s" icon={icon} disabled tabIndex={-1}>
          {children}
        </Button>
      </span>
    </Tip>
  );
}

/** Ready: pick a spool and send it. */
function Send({ plate, printer, blocked, press }: Each) {
  const [open, setOpen] = useState(false);
  useImperativeHandle(press, () => () => setOpen(true), []);
  return (
    <>
      <ActionButton icon="send" blocked={blocked} onClick={() => setOpen(true)}>
        Print
      </ActionButton>
      <SendDialog plate={plate} printer={printer} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Not sliced: ask how to start it, then slice it. It goes to the printer by itself once sliced. */
function SliceAndSend({ plate, printer, blocked, press }: Each) {
  const toast = useToast();
  const slice = useSlicePlate();
  const [open, setOpen] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const name = plate.printer.name;
  const ask = () => {
    slice.reset();
    setOpen(true);
  };
  useImperativeHandle(press, () => ask);

  const start = async (send: SendInput) => {
    // The printer's screen shows a picture of the plate: an older plate gets one drawn first.
    setDrawing(true);
    await ensurePrinterPicture(plate);
    setDrawing(false);
    // A promise, not mutate's callbacks: once it is slicing this button goes away.
    return slice.mutateAsync({ code: plate.code, send }).then(
      () => {
        cheerBuddy();
        toast.say(`Slicing ${plate.name}. It goes to the ${name} as soon as it is done.`);
        setOpen(false);
      },
      () => sadBuddy(),
    );
  };

  return (
    <>
      <ActionButton
        icon="layers"
        blocked={blocked}
        onClick={ask}
      >
        Slice and print
      </ActionButton>
      <SendOptionsDialog
        open={open}
        onClose={() => setOpen(false)}
        {...sliceAndSendWords(name)}
        plate={sendFor(plate)}
        printer={printer}
        busy={(drawing || slice.isPending) && "Starting"}
        error={slice.error}
        problem={printerProblem(printer, name)}
        onSend={(options) => void start(options)}
      />
    </>
  );
}

/** Its print failed: make it ready again, as the plate page does. Then the card offers Print. */
function Retry({ plate, press }: { plate: PlateView; press?: Press }) {
  const toast = useToast();
  const retry = useRetryPlate();
  const go = () =>
    void retry.mutateAsync(plate.code).then(
      (after) => toast.say(after.status === "ready" ? `${plate.name} is ready to print again.` : `Slicing ${plate.name} again.`),
      (error: unknown) => toast.oops(error),
    );
  useImperativeHandle(press, () => go);
  return (
    <ActionButton icon="refresh" busy={retry.isPending && "One moment"} onClick={go}>
      Try again
    </ActionButton>
  );
}

/** Printed: a new plate just like it, then its page with the send dialog. */
function Again({ plate, press }: { plate: PlateView; press?: Press }) {
  const { start, busy } = usePrintAgainFlow();
  useImperativeHandle(press, () => () => void start(plate));
  return (
    <ActionButton icon="refresh" busy={busy && "Copying"} onClick={() => void start(plate)}>
      Print again
    </ActionButton>
  );
}
