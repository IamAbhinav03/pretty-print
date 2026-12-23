import { useEffect, useState, type ReactNode } from "react";

import { useMe, useSendPlate, useSlicePlate } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { Checkbox } from "@client/ui/checkbox";
import { cheerBuddy, sadBuddy } from "@client/ui/creature";
import { Dialog } from "@client/ui/overlay";
import { FilamentChip } from "@client/ui/part-thumb";
import { PixelIcon, type IconName } from "@client/ui/pixel/icons";
import { Swatch } from "@client/ui/select";
import { useToast } from "@client/ui/toast";
import type { PlateView, PrinterView, SendInput, SendResult } from "@shared/api";
import { nozzleCount, sendProblem } from "@shared/nozzles";
import { family } from "@shared/tray-match";

import { ensurePrinterPicture } from "../plates/printer-picture";
import { SyncButton } from "../printers/sync-button";
import { bestRow, rowWarning, rowWords, sendGroups, sendOptionsFor, type SendRow } from "./send-rows";
import { loadStartChecks, saveStartChecks, type StartChecks } from "./start-checks";
import { printerProblem } from "./words";

export type SendFor = {
  /** What is being sent, shown before "needs": the plate's code, or its name before it has one. */
  what: ReactNode;
  filament: string;
  colourName: string;
  colourHex: string;
  /** The saved plate's code. */
  code?: string;
  /** The nozzle or toolhead it is sliced for (null: none chosen). Undefined for a plate not saved yet. */
  extruder?: number | null;
};

/**
 * How a print starts, asked just before it goes: which spool or toolhead
 * (by the nozzle it feeds), and a few start-up checks. Used for a ready
 * plate (send it now) and for "Send to print" on one not sliced yet (slice
 * it, then send it). Only filament of the plate's kind can be picked; one
 * on another nozzle means slicing it again for that nozzle first, which the
 * server does when `extruder` differs from the plate's. The caller does the
 * sending; `error` is what the server said, shown in the box.
 */
const familyOf = (type: string) => family(type) ?? type;

export function SendOptionsDialog({
  open,
  onClose,
  title,
  plate,
  printer,
  confirm,
  icon = "send",
  busy,
  error,
  problem,
  footnote = "Check that the bed is empty before you start.",
  onSend,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  plate: SendFor;
  printer: PrinterView | undefined;
  confirm: string;
  icon?: IconName;
  busy: string | false;
  error: Error | null;
  /** A heads-up about the printer (busy, still connecting). */
  problem: string | null;
  footnote?: ReactNode;
  onSend: (options: SendInput) => void;
}) {
  // Null until someone picks: the best match stands, even as spools change.
  const [picked, setPicked] = useState<string | null>(null);
  // The start-up checks come back as the person last left them.
  const me = useMe().data;
  const [checks, setChecks] = useState<StartChecks>(() => loadStartChecks(me?.id));
  const { bedLevelling, flowCali, timelapse } = checks;
  const check = (patch: Partial<StartChecks>) =>
    setChecks((now) => {
      const next = { ...now, ...patch };
      saveStartChecks(me?.id, next);
      return next;
    });
  const setBedLevelling = (on: boolean) => check({ bedLevelling: on });
  const setFlowCali = (on: boolean) => check({ flowCali: on });
  const setTimelapse = (on: boolean) => check({ timelapse: on });

  useEffect(() => {
    if (!open) return;
    setPicked(null);
    setChecks(loadStartChecks(me?.id));
  }, [open, me?.id]);

  const live = printer?.live?.connection === "online" ? printer.live : null;
  const groups = printer && live ? sendGroups(printer, live, { filament: plate.filament, extruder: plate.extruder }) : [];
  const many = printer ? nozzleCount(printer, live) >= 2 : false;
  const rows = groups.flatMap((g) => g.rows);
  const chosen = rows.find((r) => r.source.key === picked && !r.reason) ?? bestRow(groups, plate.colourHex);
  const usable = rows.some((r) => !r.reason);
  const bambu = printer?.link === "bambu";
  const options = sendOptionsFor(chosen, { bedLevelling, flowCali, timelapse }, plate.extruder, many);
  const warning =
    rows.length > 0 && !usable
      ? `No ${familyOf(plate.filament)} is loaded${many ? " on a nozzle that fits" : ""}. Load some, then try again.`
      : rowWarning(chosen, plate.filament, plate.colourHex);
  // The server's own check, word for word, for the nozzle it will print with.
  const blocker =
    printer && plate.extruder !== undefined && !chosen?.reslice
      ? sendProblem(printer, { extruder: options.extruder ?? plate.extruder }, chosen?.source.tray ?? null, live)
      : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            kind="main"
            icon={chosen?.reslice ? "layers" : icon}
            busy={busy}
            disabled={Boolean(blocker) || (rows.length > 0 && !usable)}
            title={blocker ?? undefined}
            onClick={() => onSend(options)}
          >
            {chosen?.reslice ? "Slice and send" : confirm}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="m-0 flex flex-wrap items-center gap-2 text-quiet">
            <span className="text-text">{plate.what}</span>
            needs
            <FilamentChip material={plate.filament} colourName={plate.colourName} colourHex={plate.colourHex} />
          </p>
          {/* Spools changed, or it still says busy: ask the printer again. */}
          {printer && <SyncButton printers={[printer]} label="Sync printer" quiet />}
        </div>

        {rows.length > 0 && (
          <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
            <legend className="mb-2 text-[0.86rem] font-semibold">{bambu ? "Print from" : "Print with"}</legend>
            {groups.map((group) => (
              <div key={group.choice.index} role="radiogroup" aria-label={group.header ?? "Spools"} className="flex min-w-0 flex-col gap-1.5">
                {/* A toolhead holds one filament: its name goes in its row; a Bambu nozzle heads its spools. */}
                {group.header && bambu && <div className="font-mono text-[0.76rem] font-semibold text-faint">{group.header}</div>}
                {group.rows.map((row) => (
                  <SourceRow key={row.source.key} row={row} tag={bambu ? null : group.header} on={chosen?.source.key === row.source.key} onPick={() => setPicked(row.source.key)} />
                ))}
              </div>
            ))}
            {warning && <p className="m-0 text-[0.86rem] font-semibold text-back-deep">{warning}</p>}
          </fieldset>
        )}

        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <legend className="mb-2 text-[0.86rem] font-semibold">Before it starts</legend>
          <Checkbox checked={bedLevelling} onChange={setBedLevelling} label="Level the bed first" showLabel />
          <Checkbox checked={flowCali} onChange={setFlowCali} label="Test the filament flow first" showLabel />
          <Checkbox checked={timelapse} onChange={setTimelapse} label="Record a timelapse" showLabel />
        </fieldset>

        {error ? (
          <Notice tone="back" title="It was not sent">
            {error.message}
          </Notice>
        ) : blocker ? (
          <Notice tone="back">{blocker}</Notice>
        ) : problem ? (
          <Notice tone="run">{problem}</Notice>
        ) : chosen?.reslice ? (
          <p className="text-[0.92rem] text-quiet">{chosen.note} Then it starts by itself. Check that the bed is empty.</p>
        ) : (
          footnote && <p className="text-[0.92rem] text-quiet">{footnote}</p>
        )}
      </div>
    </Dialog>
  );
}

/** One spool or toolhead to print from: a radio row, or a greyed one with the reason. */
function SourceRow({ row, tag, on, onPick }: { row: SendRow; /** "T3 · 0.4 mm", for a toolhead. */ tag: string | null; on: boolean; onPick: () => void }) {
  const { title, detail } = rowWords(row.source, row.unknown);
  const off = Boolean(row.reason);
  // An empty one says so in its title.
  const words = off ? (row.source.loaded ? row.reason : null) : row.note;
  return (
    <label
      className={`px flex min-w-0 items-start gap-2.5 p-2.5 ${off ? "cursor-not-allowed" : "cursor-pointer"} ${on ? "bg-card [--px-b:2px] [--px-c:var(--color-text)]" : off ? "bg-well/60 [--px-c:var(--color-rule)]" : "bg-well [--px-c:var(--color-rule)] hover:bg-card"}`}
    >
      <input type="radio" name="send-source" className="sr-only" checked={on} disabled={off} onChange={onPick} />
      <span aria-hidden className={`mt-[3px] grid size-4 flex-none place-items-center rounded-full border-2 ${off ? "border-rule" : "border-text"}`}>
        {on && <span className="size-2 rounded-full bg-text" />}
      </span>
      <Swatch hex={row.source.loaded ? row.source.colour : null} size={16} className={`mt-[2px] flex-none ${off ? "opacity-50" : ""}`} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={`flex flex-wrap items-baseline gap-x-2 text-[0.92rem] font-semibold leading-snug ${off ? "text-quiet" : ""}`}>
          {tag && <span className="font-mono text-[0.78rem] text-quiet">{tag}</span>}
          {title}
          {detail && <span className="text-[0.8rem] font-normal text-quiet">{detail}</span>}
        </span>
        {words && <span className="text-[0.8rem] leading-snug text-quiet">{words}</span>}
      </span>
    </label>
  );
}

/** What a plate's send dialog shows about it. */
export const sendFor = (plate: Pick<PlateView, "code" | "filament" | "colourName" | "colourHex" | "printer" | "extruder">): SendFor => ({
  what: <span className="font-mono text-[0.9rem]">{plate.code}</span>,
  code: plate.code,
  extruder: plate.extruder,
  filament: plate.filament,
  colourName: plate.colourName,
  colourHex: plate.colourHex,
});

/** "Send to print" on a plate not sliced yet: it is sliced first, then starts by itself. */
export const sliceAndSendWords = (printerName: string) => ({
  title: `Send to the ${printerName}`,
  confirm: "Slice and print",
  footnote: `It is sliced first, then starts on the ${printerName} by itself. Check that the bed is empty.`,
});

/**
 * After a send: the server may say the spool in the tray matched another
 * filament profile or colour than the plate was sliced with. The print has
 * gone; this offers to slice it again.
 */
export function useSendWarning() {
  const toast = useToast();
  const slice = useSlicePlate();
  return (result: Pick<SendResult, "code" | "name" | "warning">) => {
    if (!result.warning) return;
    toast.warn(result.warning, {
      label: "Slice again",
      run: () => slice.mutate({ code: result.code }, { onSuccess: () => toast.say(`Slicing ${result.name} again.`), onError: (e) => toast.oops(e) }),
    });
  };
}

/**
 * The last look before a ready plate goes to its printer. The server has
 * the final word (a demo plate was never sliced, a printer may be away),
 * and what it says shows here. A plate without its printer pictures gets
 * them drawn first, so the printer's screen shows what is printing.
 */
export function SendDialog({ plate, printer, open, onClose }: { plate: PlateView; printer: PrinterView | undefined; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const send = useSendPlate();
  const warn = useSendWarning();
  const [drawing, setDrawing] = useState(false);
  const name = plate.printer.name;

  useEffect(() => {
    if (open) send.reset();
  }, [open]);

  const start = async (options: SendInput) => {
    setDrawing(true);
    await ensurePrinterPicture(plate);
    setDrawing(false);
    // A promise, not mutate's callbacks: once the plate turns to "sending" this dialog goes away.
    return send.mutateAsync({ code: plate.code, ...options }).then(
      (result) => {
        cheerBuddy();
        toast.say(`${plate.code} is on its way to the ${name}.`);
        warn(result);
        onClose();
      },
      (error: unknown) => {
        sadBuddy();
        toast.oops(error);
      },
    );
  };

  return (
    <SendOptionsDialog
      open={open}
      onClose={onClose}
      title={`Send to the ${name}`}
      plate={sendFor(plate)}
      printer={printer}
      confirm="Start printing"
      busy={(drawing || send.isPending) && "Sending"}
      error={send.error}
      problem={printerProblem(printer, name)}
      onSend={(options) => void start(options)}
    />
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
