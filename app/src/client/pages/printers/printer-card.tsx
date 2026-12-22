import { useState, type ReactNode } from "react";
import { Link } from "react-router";

import { Badge, IdChip, PlateBadge, Tag } from "@client/ui/badge";
import { Button } from "@client/ui/button";
import { FilamentChip } from "@client/ui/part-thumb";
import { PixelIcon, type IconName } from "@client/ui/pixel/icons";
import { PercentBar } from "@client/ui/progress";
import { Swatch } from "@client/ui/select";
import { Card, Fact } from "@client/ui/surface";
import type { PlateView, PrinterView } from "@shared/api";
import { PRINTER_BEDS } from "@shared/geometry/printers";
import type { AmsTray } from "@shared/printer-state";

import { LiveCamera } from "./camera";
import { PrinterControls } from "./controls";
import { ArtFloor, PrinterArt, slotsOf } from "./printer-art";
import { SetUp } from "./set-up";
import { Temperatures } from "./temps";
import { DEVELOPER_MODE, minutesLeft, onlineOf, readingOf, slotName, type Doing } from "./words";

/** One printer: who it is, what it is doing, what is loaded, and how it is reached. */
export function PrinterCard({
  printer,
  plate,
  ready,
}: {
  printer: PrinterView;
  /** The plate on its bed, printing or being sent. */ plate: PlateView | null;
  /** Plates sliced for it, waiting. */ ready: number;
}) {
  const [settingUp, setSettingUp] = useState(false);
  const reading = readingOf(printer);
  const online = onlineOf(printer.live);
  const using = online?.trays.find((t) => t.index === online.trayNow);
  const { width, depth, height } = PRINTER_BEDS[printer.bed];

  // What is on the bed: the printer's own word when it is answering, else the plate marked as printing on it.
  const printerBusy = reading.doing === "printing" || reading.doing === "paused";
  const busy = printerBusy || (!online && plate !== null);
  const doing: Doing = !online && plate ? (plate.status === "sending" ? "idle" : "printing") : reading.doing;
  const percent = (printerBusy ? online?.percent : plate?.progress?.percent) ?? 0;

  return (
    <Card as="article" className="flex h-full flex-col" aria-labelledby={`printer-${printer.code}`}>
      <div className="ground relative flex h-[235px] flex-none items-end justify-center overflow-hidden lg:h-[304px]">
        <ArtFloor className="absolute inset-x-0 bottom-0 h-[24px] w-full" />
        <PrinterArt
          bed={printer.bed}
          doing={doing}
          on={reading.on}
          percent={percent}
          thread={using?.colour ?? plate?.colourHex ?? null}
          slots={slotsOf(online?.trays, using)}
          unplugged={!printer.configured}
          className="relative mb-[24px]"
        />
        {printer.configured && <LiveCamera key={printer.host} printer={printer} />}
      </div>

      <div className="flex flex-1 flex-col gap-5 border-t border-rule p-5 sm:p-6">
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 id={`printer-${printer.code}`} className="font-hand text-[1.7rem] leading-none">
                {printer.name}
              </h2>
              <IdChip code={printer.code} />
            </div>
            <p className="mt-1.5 text-[0.9rem] text-quiet">
              {printer.model} <span className="text-faint">·</span>{" "}
              <span className="font-mono text-[0.84rem]">
                {width} × {depth} × {height} mm
              </span>
            </p>
          </div>
          <span aria-live="polite" className="flex flex-wrap items-center gap-1.5">
            <Badge tone={reading.tone} live={reading.live}>
              {reading.words}
            </Badge>
          </span>
        </header>

        {busy ? <OnTheBed printer={printer} plate={plate} doing={reading.doing} /> : <Free printer={printer} ready={ready} />}

        <Help printer={printer} />

        {online && online.trays.length > 0 && <Trays trays={online.trays} using={online.trayNow} />}

        <section aria-label="LAN details" className="mt-auto border-t border-rule pt-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">LAN details</h3>
            <Button size="s" icon={printer.configured ? "pencil" : "plus"} onClick={() => setSettingUp(true)}>
              {printer.configured ? "Change" : "Set up"}
            </Button>
          </div>
          <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-3.5">
            <Fact label="Address">{printer.host ? <span className="font-mono text-[0.88rem]">{printer.host}</span> : <NotSet />}</Fact>
            <Fact label="Serial number">{printer.serial ? <span className="break-all font-mono text-[0.88rem]">{printer.serial}</span> : <NotSet />}</Fact>
            <Fact label="Access code">
              {printer.hasAccessCode ? (
                <span className="inline-flex items-center gap-1.5">
                  <PixelIcon name="lock" size={12} className="text-done-deep" />
                  Saved
                </span>
              ) : (
                <NotSet />
              )}
            </Fact>
            <Fact label="Build plate">{printer.bedType}</Fact>
          </dl>
        </section>
      </div>
      <SetUp printer={printer} open={settingUp} onClose={() => setSettingUp(false)} />
    </Card>
  );
}

const NotSet = () => <span className="font-normal text-faint">Not set</span>;

/** The plate it is printing, how far along, and what is left. */
function OnTheBed({ printer, plate, doing }: { printer: PrinterView; plate: PlateView | null; doing: Doing }) {
  const online = onlineOf(printer.live);
  const fromPrinter = online && (doing === "printing" || doing === "paused");
  const percent = fromPrinter ? online.percent : (plate?.progress?.percent ?? null);
  const layer = fromPrinter ? online.layer : (plate?.progress?.layer ?? null);
  const layers = fromPrinter ? online.totalLayers : (plate?.progress?.totalLayers ?? null);
  const left = minutesLeft(fromPrinter ? online.remainingMinutes : plate?.progress?.remainingMinutes);
  const jobs = plate ? new Set(plate.items.map((i) => i.jobCode)).size : 0;

  return (
    <div className="px bg-well p-4 [--px-c:var(--color-rule)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">On the bed</span>
        {doing === "paused" ? (
          <Badge tone="plan" size="s">
            Paused
          </Badge>
        ) : plate ? (
          <PlateBadge status={plate.status} size="s" />
        ) : (
          <Badge tone="run" live size="s">
            Printing
          </Badge>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {plate ? (
          <>
            <Link to={`/plates/${plate.code}`} className="font-mono text-[0.95rem] font-semibold text-link hover:underline">
              {plate.code}
            </Link>
            <FilamentChip material={plate.filament} colourName={plate.colourName} colourHex={plate.colourHex} />
            <span className="text-[0.86rem] text-quiet">
              {plate.objectCount} {plate.objectCount === 1 ? "object" : "objects"} from {jobs} {jobs === 1 ? "print" : "prints"}
            </span>
          </>
        ) : (
          <span className="font-semibold">{online?.subtask ?? "A print started on the printer"}</span>
        )}
      </div>

      {percent != null ? (
        <div className="mt-3.5">
          <div className="flex items-center gap-3">
            <PercentBar percent={percent} className="flex-1" />
            <span className="tnum w-11 text-right font-hand text-[1.35rem] leading-none">{Math.round(percent)}%</span>
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-x-4 font-mono text-[0.8rem] text-quiet">
            <span>{layer != null && layers ? `Layer ${layer} of ${layers}` : "\u00a0"}</span>
            {left && <span>{left}</span>}
          </div>
        </div>
      ) : (
        <p className="mb-0 mt-2.5 text-[0.86rem] text-quiet">Started on the printer by hand, so there is no live progress. Set the printer up to follow it here.</p>
      )}
      {!fromPrinter && percent != null && !online && (
        <p className="mb-0 mt-2 text-[0.8rem] text-faint">Last progress saved with the plate. It updates live once the printer is connected.</p>
      )}
      {fromPrinter && <Temperatures live={online} model={printer.model} className="mt-3 border-t border-dashed border-rule pt-3" />}
      {fromPrinter && (
        <div className="mt-3.5">
          {/* Our plate only when the printer says it is running that plate (its task name is the plate code). */}
          <PrinterControls printer={printer} plateCode={plate && online.subtask === plate.code ? plate.code : null} />
        </div>
      )}
    </div>
  );
}

/** Nothing on the bed: how many plates are lined up for it. */
function Free({ printer, ready }: { printer: PrinterView; ready: number }) {
  const online = onlineOf(printer.live);
  return (
    <div className="flex items-center gap-3 text-[0.92rem]">
      <span className="px grid size-9 flex-none place-items-center bg-well [--px-c:var(--color-rule)]">
        <PixelIcon name="plate" size={18} className="text-quiet" />
      </span>
      <div className="min-w-0">
        <div className="font-semibold">{online ? "Nothing on the bed" : "Nothing marked as printing"}</div>
        <div className="text-[0.86rem] text-quiet">
          {ready > 0 ? (
            <>
              <Link to="/plates" className="font-semibold text-link hover:underline">
                {ready} {ready === 1 ? "plate is" : "plates are"} ready
              </Link>{" "}
              for it.
            </>
          ) : (
            "No plates are waiting for it."
          )}
        </div>
      </div>
      <div className="ml-auto">
        <PrinterControls printer={printer} />
      </div>
    </div>
  );
}

/** A box that says what is wrong, or what to do, in plain words. */
function Note({ tone, icon, title, children }: { tone: "info" | "warn" | "bad"; icon: IconName; title: string; children: ReactNode }) {
  const look = {
    info: "bg-link-wash/60 [--px-c:color-mix(in_srgb,var(--color-link)_18%,var(--color-link-wash))] text-link",
    warn: "bg-run-wash [--px-c:color-mix(in_srgb,var(--color-part)_50%,var(--color-run-wash))] text-run-deep",
    bad: "bg-back-wash [--px-c:color-mix(in_srgb,var(--color-back)_25%,var(--color-back-wash))] text-back-deep",
  }[tone];
  return (
    <div className={`px flex gap-3 p-3.5 ${look}`}>
      <PixelIcon name={icon} size={18} className="mt-px flex-none" />
      <div className="min-w-0 text-[0.88rem] leading-snug text-text">
        <div className="font-bold">{title}</div>
        <div className="mt-0.5 text-quiet">{children}</div>
      </div>
    </div>
  );
}

/** Why it cannot be watched or told to print, and what to do about it. */
function Help({ printer }: { printer: PrinterView }) {
  const live = printer.live;
  if (!printer.configured) {
    return (
      <Note tone="info" icon="info" title="Not connected yet">
        Add its address, serial number and access code to watch it live and send plates straight to it. Until then, download a plate's file and start it on the printer.
      </Note>
    );
  }
  if (!live || live.connection === "connecting") {
    return (
      <Note tone="info" icon="refresh" title="Connecting">
        Reaching the printer at <span className="font-mono">{printer.host}</span>. This takes a few seconds.
      </Note>
    );
  }
  if (live.connection === "offline") {
    return (
      <Note tone="warn" icon="warning" title="Not answering">
        Nothing came back from <span className="font-mono">{printer.host}</span>. Check it is switched on, on the same network, and that LAN Only Mode is still on.
      </Note>
    );
  }
  if (live.connection === "error") {
    return (
      <Note tone="bad" icon="warning" title="Can't connect">
        {live.error ?? "The printer turned Pretty Print away."} If the access code was reset on the printer, type the new one.
      </Note>
    );
  }
  if (live.commandsAllowed === false) {
    return (
      <Note tone="warn" icon="lock" title="Watch only">
        {DEVELOPER_MODE}
      </Note>
    );
  }
  if (live.gcodeState === "FAILED") {
    return (
      <Note tone="bad" icon="warning" title="The last print stopped">
        Clear the bed, then it is free for the next plate.
      </Note>
    );
  }
  if (live.gcodeState === "FINISH") {
    return (
      <Note tone="info" icon="check" title="Print finished">
        Take the print off the bed before the next plate goes on.
      </Note>
    );
  }
  return null;
}

/** What is in each slot of the filament box. */
function Trays({ trays, using }: { trays: AmsTray[]; using: number | null }) {
  return (
    <div>
      <div className="mb-2 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">Loaded filament</div>
      <ul aria-label="Loaded filament" className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4">
        {trays.map((tray) => (
          <li
            key={tray.index}
            className={`px flex min-w-0 flex-col gap-1 bg-well p-2.5 ${tray.index === using ? "[--px-b:2px] [--px-c:var(--color-run)]" : "[--px-c:var(--color-rule)]"}`}
          >
            <span className="flex items-center justify-between gap-1">
              <span className="font-mono text-[0.76rem] font-semibold text-quiet">{slotName(tray, trays)}</span>
              {tray.index === using && <Tag className="!h-4 !px-1 !text-[0.66rem]">In use</Tag>}
            </span>
            <span className="flex min-w-0 items-center gap-1.5 text-[0.88rem] font-semibold">
              <Swatch hex={tray.type ? tray.colour : null} size={14} />
              <span className="truncate">{tray.type ?? "Empty"}</span>
            </span>
            {tray.remain != null && tray.type ? (
              <span className="text-[0.78rem] text-quiet">{tray.remain}% left</span>
            ) : (
              <span className="text-[0.78rem] text-faint">{tray.type ? "—" : "\u00a0"}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
