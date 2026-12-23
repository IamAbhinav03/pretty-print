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
import { formatDuration, formatGrams } from "@shared/format";
import { nozzleBlock, nozzleChoices, plateSize, sendProblem, type NozzleChoice } from "@shared/nozzles";
import { family } from "@shared/tray-match";

import { ensurePrinterPicture } from "../plates/printer-picture";
import { SyncButton } from "../printers/sync-button";
import { NozzleHeads, headsOf } from "./nozzle-heads";
import { bestRow, rowWarning, rowWords, sendGroups, sendOptionsFor, zoneWords, type SendRow } from "./send-rows";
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
  /** The nozzle size it is for, when not the printer's own. */
  nozzle?: string | null;
  /** The nozzles that reach every part of it (null or missing: any); see plateReach. */
  reach?: number[] | null;
  /** Its picture, for the strip at the top. */
  pictureUrl?: string | null;
  /** What the slicer predicted, once sliced. */
  grams?: number | null;
  seconds?: number | null;
};

const familyOf = (type: string) => family(type) ?? type;

/**
 * How a print starts, asked just before it goes. From the top: the plate
 * (picture, name, weight and time); the printer's nozzles or toolheads seen
 * from above, each with its live size and filament, greyed with the reason
 * when this plate cannot use it (another size, or a part only the other
 * nozzle reaches); the spools that feed the chosen one, the best match picked;
 * the start-up checks, folded away; and the one big button. One-nozzle
 * printers skip the nozzles, printers that report nothing skip the spools.
 * Used for a ready plate (send it now) and for "Send to print" on one not
 * sliced yet (slice it, then send it). Picking another nozzle than the plate
 * was sliced for means slicing it again first, which the server does when
 * `extruder` differs from the plate's. The caller does the sending; `error`
 * is what the server said, shown in the box.
 */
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
  const [pickedHead, setPickedHead] = useState<number | null>(null);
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

  useEffect(() => {
    if (!open) return;
    setPicked(null);
    setPickedHead(null);
    setChecks(loadStartChecks(me?.id));
  }, [open, me?.id]);

  const live = printer?.live?.connection === "online" ? printer.live : null;
  const view = printer && live ? printer : undefined;
  const sendPlate = { filament: plate.filament, extruder: plate.extruder, nozzle: plate.nozzle, reach: plate.reach };
  const groups = view ? sendGroups(view, live, sendPlate) : [];
  const choices = view ? nozzleChoices(view, live) : [];
  const many = choices.length >= 2;
  const bambu = printer?.link === "bambu";
  const needs = { size: view ? plateSize(view, plate) : "", reach: many ? plate.reach : null };
  // A toolhead is its own filament: one that holds the wrong one, or none, cannot be picked either.
  const blockedOf = (c: NozzleChoice) => {
    if (!view) return null;
    const own = nozzleBlock(c, choices, needs);
    if (own || bambu) return own;
    const row = groups.find((g) => g.choice.index === c.index)?.rows[0];
    return row?.reason ?? (row ? null : "No filament loaded.");
  };
  const heads = view && many ? headsOf(view, choices, blockedOf) : [];

  // The nozzle: the one picked, else the one the best spool feeds, else the plate's own, else the first that can.
  const overall = bestRow(groups, plate.colourHex);
  const free = (i: number | null | undefined) => (i != null && heads.some((h) => h.index === i && !h.blocked) ? i : null);
  const head = many ? (free(pickedHead) ?? overall?.nozzle ?? free(plate.extruder) ?? heads.find((h) => !h.blocked)?.index ?? null) : null;
  const shown = many ? groups.filter((g) => g.choice.index === head) : groups;
  const rows = shown.flatMap((g) => g.rows);
  const allRows = groups.flatMap((g) => g.rows);
  const chosen = rows.find((r) => r.source.key === picked && !r.reason) ?? bestRow(shown, plate.colourHex);
  const usable = rows.some((r) => !r.reason);
  const options = sendOptionsFor(chosen, { bedLevelling, flowCali, timelapse }, plate.extruder, many);
  const headLabel = choices.find((c) => c.index === head)?.label.toLowerCase();
  const warning =
    allRows.length === 0
      ? null
      : many && head != null && rows.length === 0
        ? `Nothing is loaded on the ${headLabel}.`
        : !usable
          ? `No ${familyOf(plate.filament)} that fits is loaded${many && headLabel ? ` on the ${headLabel}` : ""}. Load some, then try again.`
          : rowWarning(chosen, plate.filament, plate.colourHex);
  // The server's own check, word for word, for the nozzle it will print with.
  const blocker =
    printer && plate.extruder !== undefined && !chosen?.reslice
      ? sendProblem(printer, { extruder: options.extruder ?? plate.extruder, nozzle: plate.nozzle, reach: plate.reach }, chosen?.source.tray ?? null, live)
      : null;
  const zone = many && plate.reach ? zoneWords(plate.reach, choices) : null;
  const cannot = Boolean(blocker) || (allRows.length > 0 && !usable);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="40rem"
      title={title}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button kind="main" size="l" icon={chosen?.reslice ? "layers" : icon} busy={busy} disabled={cannot} title={blocker ?? undefined} onClick={() => onSend(options)} className="max-sm:flex-1">
            {chosen?.reslice ? "Slice and send" : confirm}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <PlateStrip plate={plate} printer={printer} />

        {heads.length > 0 && (
          <NozzleHeads
            heads={heads}
            value={head}
            name="send-head"
            legend={bambu ? "Nozzle" : "Toolhead"}
            quiet={zone ? (reason) => reason.startsWith("Part of the plate is where") : undefined}
            onChange={(index) => {
              setPickedHead(index);
              setPicked(null);
            }}
          />
        )}

        {zone && <ZoneNote>{zone}</ZoneNote>}

        {/* A toolhead holds one filament, shown on the head itself; a Bambu nozzle is fed by spools to pick from. */}
        {rows.length > 0 && (bambu || !many) && (
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-2 text-[0.86rem] font-semibold">{many && headLabel ? `Spools on the ${headLabel}` : bambu ? "Print from" : "Print with"}</legend>
            <div role="radiogroup" aria-label="Spools" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {rows.map((row) => (
                <SourceCard key={row.source.key} row={row} plate={plate} best={row === overall || row === bestRow(shown, plate.colourHex)} on={chosen?.source.key === row.source.key} onPick={() => setPicked(row.source.key)} />
              ))}
            </div>
          </fieldset>
        )}
        {warning && (
          <p className="m-0 flex items-start gap-1.5 text-[0.86rem] font-semibold leading-snug text-back-deep">
            <PixelIcon name="warning" size={14} className="mt-[2px] flex-none" />
            {warning}
          </p>
        )}

        <MoreOptions checks={checks} onChange={check} bambu={printer ? bambu : true} />

        {error ? (
          <Notice tone="back" title="It was not sent">
            {error.message}
          </Notice>
        ) : blocker ? (
          <Notice tone="back">{blocker}</Notice>
        ) : problem ? (
          <Notice tone="run">{problem}</Notice>
        ) : chosen?.reslice ? (
          <p className="m-0 text-[0.9rem] text-quiet">{chosen.note} Then it starts by itself. Check that the bed is empty.</p>
        ) : (
          footnote && <p className="m-0 text-[0.9rem] text-quiet">{footnote}</p>
        )}
      </div>
    </Dialog>
  );
}

/** The plate at the top: its picture, name and code, filament, and what the slicer predicted. */
function PlateStrip({ plate, printer }: { plate: SendFor; printer: PrinterView | undefined }) {
  const sliced = plate.grams != null || plate.seconds != null;
  return (
    <div className="flex items-center gap-3.5 border-b-2 border-dashed border-rule pb-4">
      <div className="px grid size-16 flex-none place-items-center overflow-hidden bg-(--ui-picture) [--px-c:var(--color-ink)] [--px-b:1.5px] [--px-r:8px]">
        {plate.pictureUrl ? <img src={plate.pictureUrl} alt="" className="size-full object-contain" /> : <PixelIcon name="plate" size={28} className="text-faint" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="min-w-0 truncate text-[1.02rem] font-semibold">{plate.what}</span>
          {plate.code && plate.what !== plate.code && <span className="font-mono text-[0.78rem] text-quiet">{plate.code}</span>}
        </div>
        <FilamentChip material={plate.filament} colourName={plate.colourName} colourHex={plate.colourHex} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.82rem] text-quiet">
          {sliced ? (
            <>
              <span className="tnum inline-flex items-center gap-1">
                <PixelIcon name="weight" size={12} />
                {formatGrams(plate.grams)}
              </span>
              <span className="tnum inline-flex items-center gap-1">
                <PixelIcon name="clock" size={12} />
                {formatDuration(plate.seconds)}
              </span>
            </>
          ) : (
            <span>Not sliced yet</span>
          )}
        </div>
      </div>
      {/* Spools changed, or it still says busy: ask the printer again. */}
      {printer && (
        <div className="flex-none self-start">
          <SyncButton printers={[printer]} label="Sync" quiet />
        </div>
      )}
    </div>
  );
}

/** The strip only one nozzle reaches, in words, with a little hatched patch like the one on the bed. */
function ZoneNote({ children }: { children: ReactNode }) {
  return (
    <div className="px flex items-start gap-2.5 bg-run-wash p-3 text-[0.88rem] leading-snug text-run-deep [--px-c:color-mix(in_srgb,var(--color-run)_45%,var(--color-run-wash))]">
      <span aria-hidden className="hatch mt-px size-4 flex-none rounded-[3px] shadow-[0_0_0_1.5px_var(--color-run-deep)] [--hatch:color-mix(in_srgb,var(--color-run-deep)_55%,transparent)]" />
      <span>{children}</span>
    </div>
  );
}

/** One spool to print from: a swatch card, or a greyed one with the reason. */
function SourceCard({ row, plate, best, on, onPick }: { row: SendRow; plate: SendFor; best: boolean; on: boolean; onPick: () => void }) {
  const { title, detail } = rowWords(row.source, row.unknown);
  const off = Boolean(row.reason);
  const otherColour = !off && Boolean(rowWarning(row, plate.filament, plate.colourHex));
  // An empty one says so in its title.
  const words = off ? (row.source.loaded ? row.reason : null) : row.note;
  return (
    <label
      className={`px group relative flex min-w-0 flex-col gap-1.5 p-2.5 ${off ? "cursor-not-allowed bg-well/60 [--px-c:var(--color-rule)]" : "cursor-pointer"} ${
        on ? "bg-link-wash [--px-b:2.5px] [--px-c:var(--color-link)] [--px-d:3px] [--px-dc:var(--color-link)]" : off ? "" : "bg-card [--px-c:var(--color-ink)] [--px-d:2px] [--px-dc:var(--color-ink)] hover:-translate-y-px hover:[--px-d:3px]"
      } has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-link`}
    >
      <input type="radio" name="send-source" className="sr-only" checked={on} disabled={off} onChange={onPick} />
      <span className="flex items-center justify-between gap-2">
        <Swatch hex={row.source.loaded ? row.source.colour : null} size={26} className={off ? "opacity-40" : ""} />
        {on ? (
          <PixelIcon name="check" size={16} className="text-link" label="Picked" />
        ) : best && !off && !otherColour ? (
          <span className="text-[0.7rem] font-semibold text-done-deep">Best match</span>
        ) : otherColour ? (
          <span className="text-[0.7rem] font-semibold text-run-deep">Other colour</span>
        ) : null}
      </span>
      <span className={`line-clamp-2 text-[0.86rem] font-semibold leading-tight ${off ? "text-faint" : ""}`}>{title}</span>
      {detail && <span className="text-[0.74rem] leading-snug text-quiet">{detail}</span>}
      {words && <span className={`text-[0.74rem] leading-snug ${off ? "text-faint" : "text-quiet"}`}>{words}</span>}
    </label>
  );
}

/** The start-up checks, folded into one row that says what is on. */
function MoreOptions({ checks, onChange, bambu }: { checks: StartChecks; onChange: (patch: Partial<StartChecks>) => void; bambu: boolean }) {
  const on = [checks.bedLevelling && "Bed levelling", checks.flowCali && "flow test", checks.timelapse && "timelapse"].filter((x): x is string => Boolean(x));
  const said = on.length > 1 ? `${on.slice(0, -1).join(", ")} and ${on.at(-1)}` : (on[0] ?? "");
  const summary = said ? `${said[0]!.toUpperCase()}${said.slice(1)} on` : "Everything off";
  if (!bambu) return null;
  return (
    <details className="group/more px bg-well [--px-c:var(--color-rule)] open:bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-[inherit] px-3 py-2.5 outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-link [&::-webkit-details-marker]:hidden">
        <PixelIcon name="gear" size={16} className="flex-none text-quiet" />
        <span className="text-[0.9rem] font-semibold">More options</span>
        <span className="min-w-0 flex-1 truncate text-[0.82rem] text-quiet">{summary}</span>
        <PixelIcon name="down" size={14} className="flex-none text-quiet transition-transform group-open/more:rotate-180" />
      </summary>
      <div className="flex flex-col gap-2.5 border-t border-dashed border-rule px-3 pb-3 pt-3">
        <Checkbox checked={checks.bedLevelling} onChange={(v) => onChange({ bedLevelling: v })} label="Level the bed first" showLabel />
        <Checkbox checked={checks.flowCali} onChange={(v) => onChange({ flowCali: v })} label="Test the filament flow first" showLabel />
        <Checkbox checked={checks.timelapse} onChange={(v) => onChange({ timelapse: v })} label="Record a timelapse" showLabel />
      </div>
    </details>
  );
}

/** What a plate's send dialog shows about it. */
export const sendFor = (
  plate: Pick<PlateView, "code" | "name" | "filament" | "colourName" | "colourHex" | "printer" | "extruder" | "nozzle" | "reach" | "pictureUrl" | "grams" | "seconds">,
): SendFor => ({
  what: plate.name,
  code: plate.code,
  extruder: plate.extruder,
  nozzle: plate.nozzle,
  reach: plate.reach,
  pictureUrl: plate.pictureUrl,
  grams: plate.grams,
  seconds: plate.seconds,
  filament: plate.filament,
  colourName: plate.colourName,
  colourHex: plate.colourHex,
});

/** "Send to print" on a plate not sliced yet: it is sliced first, then starts by itself. */
export const sliceAndSendWords = (printerName: string) => ({
  title: "Send to print",
  confirm: `Slice and send to the ${printerName}`,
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
      title="Send to print"
      plate={sendFor(plate)}
      printer={printer}
      confirm={`Send to the ${name}`}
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
