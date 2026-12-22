import { useState } from "react";

import { Button } from "@client/components/button";
import { Swatch } from "@client/components/doodles";
import { Sheet } from "@client/components/sheet";
import type { PrinterView } from "@shared/api";
import { PRINTER_BEDS, type PrinterId } from "@shared/geometry/printers";
import type { AmsTray } from "@shared/printer-state";

import { PrinterDrawing } from "./printer-drawing";
import { Progress } from "./progress";
import { SetUp } from "./set-up";
import type { Spool } from "./spool-box";
import { DEVELOPER_MODE, doingOf, minutesLeft, slotName } from "./words";

const PANEL: Record<PrinterId, string> = { H2C: "#dce2ff", P2S: "#ffdbe7" };

/** Four slots for the box on top: the unit being printed from, or the first one. Blank spools when nobody knows. */
function slotsOf(trays: AmsTray[] | undefined, using: AmsTray | undefined): Array<Spool | null> {
  if (!trays?.length) return Array.from({ length: 4 }, () => ({ colour: null, remain: null }));
  const unit = (using ?? trays[0]!).unit;
  const mine = trays.filter((t) => t.unit === unit);
  return Array.from({ length: 4 }, (_, i) => (mine[i]?.type ? mine[i] : null));
}

/** One printer: what it is doing now, and what is loaded. */
export function PrinterCard({ printer }: { printer: PrinterView }) {
  const [settingUp, setSettingUp] = useState(false);
  const { doing, words, more } = doingOf(printer);
  const online = printer.live?.connection === "online" ? printer.live : null;
  const busy = online && (doing === "printing" || doing === "paused") ? online : null;
  const using = online?.trays.find((t) => t.index === online.trayNow);
  const { width, depth, height } = PRINTER_BEDS[printer.bed];

  return (
    <Sheet radius={14} shadow={4} cap={PANEL[printer.bed]} className="flex h-full flex-col">
      {/* Next to a printer with more to say, the picture takes the spare room. */}
      <div data-cap className="squared relative min-h-[clamp(230px,60vw,340px)] flex-1">
        <div className="absolute inset-x-3 bottom-0 top-5">
          <PrinterDrawing bed={printer.bed} doing={doing} on={online !== null} percent={online?.percent ?? 0} thread={using?.colour ?? "var(--color-orange)"} slots={slotsOf(online?.trays, using)} />
        </div>
      </div>

      <div className="flex flex-col gap-5 px-5 pb-6 pt-5 sm:px-7">
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 className="text-[1.7rem]">{printer.name}</h2>
            <p className="code text-pencil">
              {width} × {depth} × {height} mm
            </p>
          </div>
          <p aria-live="polite" className="mt-1 text-[1.08rem] font-semibold">
            {words}
            {busy?.subtask ? ` ${busy.subtask}` : ""}
          </p>
          {more && <p className="text-pencil">{more}</p>}
        </div>

        {busy && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-5">
              <div className="min-w-0 flex-1">
                <Progress percent={busy.percent ?? 0} label={`${printer.name} print`} paused={doing === "paused"} />
              </div>
              <p className="count text-[1.7rem]">{Math.round(busy.percent ?? 0)}%</p>
            </div>
            <p className="code flex flex-wrap justify-between gap-x-4">
              {busy.layer != null && busy.totalLayers ? <span>{`Layer ${busy.layer} of ${busy.totalLayers}`}</span> : null}
              <span>{minutesLeft(busy.remainingMinutes)}</span>
            </p>
          </div>
        )}

        {online?.commandsAllowed === false && (
          <Sheet radius={8} fill="#fff3cd" line="none" className="px-4 py-3 text-[0.98rem]">
            {DEVELOPER_MODE}
          </Sheet>
        )}

        {online && online.trays.length > 0 && <Loaded trays={online.trays} />}

        <Button onClick={() => setSettingUp(true)} className="self-start">
          {printer.configured ? "Change details" : "Set up"}
        </Button>
      </div>
      <SetUp printer={printer} open={settingUp} onClose={() => setSettingUp(false)} />
    </Sheet>
  );
}

/** What is in each slot, as a row with lines between. */
function Loaded({ trays }: { trays: AmsTray[] }) {
  return (
    // The line on the left of each row's first slot hangs outside, where it is cut off.
    <div className="overflow-hidden border-0 border-t border-solid border-ink/15 pt-4">
      <ul aria-label="Loaded filament" className="-ml-4 mb-0 mt-0 flex list-none flex-wrap gap-y-4 p-0">
        {trays.map((tray) => (
          <li key={tray.index} className="min-w-[40%] flex-1 sm:min-w-[6.4rem] border-0 border-l border-solid border-ink/15 px-4">
            <span className="code block text-pencil">{slotName(tray, trays).replace("slot ", "")}</span>
            <span className="mt-1 flex items-center gap-2 font-semibold">
              <Swatch colour={tray.colour} size={20} />
              {tray.type ?? "Empty"}
            </span>
            {tray.remain != null && <span className="block text-[0.95rem] text-pencil">{tray.remain}% left</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
