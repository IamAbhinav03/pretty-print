import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { Badge, IdChip, Tag } from "@client/ui/badge";
import { Button } from "@client/ui/button";
import { useContextMenu, type MenuEntry } from "@client/ui/context-menu";
import { PixelIcon, type IconName } from "@client/ui/pixel/icons";
import { Swatch } from "@client/ui/select";
import { Card, Fact } from "@client/ui/surface";
import type { PlateView, PrinterView } from "@shared/api";
import { toolheadBlocked } from "@shared/printer-controls";
import { PRINTER_BEDS } from "@shared/geometry/printers";
import type { AmsTray } from "@shared/printer-state";

import { LiveCamera } from "./camera";
import { PrinterControls } from "./controls";
import { JobSection } from "./job";
import { ArtFloor, PrinterArt, slotsOf } from "./printer-art";
import { SetUp } from "./set-up";
import { ControlsPanel } from "./toolhead";
import { DEVELOPER_MODE, jobShownOf, onlineOf, readingOf, slotName, type Doing } from "./words";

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
  const [controlsOpen, setControlsOpen] = useState(false);
  const [watch, setWatch] = useState(0);
  const panelId = useId();
  const reading = readingOf(printer);
  const online = onlineOf(printer.live);
  const using = online?.trays.find((t) => t.index === online.trayNow);
  const { width, depth, height } = PRINTER_BEDS[printer.bed];

  // What is on the bed: the printer's own word when it is answering, else the plate marked as printing on it.
  const printerBusy = reading.doing === "printing" || reading.doing === "paused";
  const busy = printerBusy || (!online && plate !== null);
  const doing: Doing = !online && plate ? (plate.status === "sending" ? "idle" : "printing") : reading.doing;
  const percent = (printerBusy ? online?.percent : plate?.progress?.percent) ?? 0;

  // Our plate, when the printer says it is running that plate: Cancel marks it failed.
  const shown = jobShownOf(printer);
  const plateCode = shown.kind === "now" ? shown.job.code : null;
  const controlsWhy = toolheadBlocked(printer);
  const toggleControls = () => setControlsOpen((o) => !o);
  const menu = useContextMenu(
    (): MenuEntry[] => [
      !busy && { label: controlsOpen ? "Close controls" : "Open controls", icon: "gear", onSelect: toggleControls, disabled: controlsWhy ?? false },
      shown.kind === "now" && { kind: "link", label: `Open ${shown.job.code}, printing now`, icon: "plate", to: `/plates/${shown.job.code}` },
      shown.kind === "last" && { kind: "link", label: `Open ${shown.job.code}, the last plate`, icon: "plate", to: `/plates/${shown.job.code}` },
      printer.configured && { label: "Watch the camera", icon: "eye", onSelect: () => setWatch((n) => n + 1) },
      { label: printer.configured ? "Change LAN details" : "Set up", icon: printer.configured ? "pencil" : "plus", onSelect: () => setSettingUp(true) },
      { kind: "separator" },
      { kind: "copy", label: `Copy ${printer.code}`, icon: "copy", text: printer.code },
      (shown.kind === "now" || shown.kind === "last") && { kind: "copy", label: `Copy ${shown.job.code}`, icon: "copy", text: shown.job.code },
    ],
    { label: printer.name },
  );

  return (
    <Card as="article" className="flex flex-col" {...menu} aria-labelledby={`printer-${printer.code}`}>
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
        {printer.configured && <LiveCamera key={printer.host} printer={printer} request={watch} />}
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

        <Help printer={printer} />

        {online && online.trays.length > 0 && <Trays trays={online.trays} using={online.trayNow} />}

        <JobSection printer={printer} />

        <Actions printer={printer} ready={ready} plateCode={plateCode} open={controlsOpen} onToggle={toggleControls} panelId={panelId} />
        <ControlsPanel printer={printer} open={controlsOpen && !busy} id={panelId} />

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

/** Under the job: plates waiting for it, and its buttons (Pause and Cancel while it prints; Controls when it is free). */
function Actions({ printer, ready, plateCode, open, onToggle, panelId }: { printer: PrinterView; ready: number; plateCode: string | null; open: boolean; onToggle: () => void; panelId: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-rule pt-4 text-[0.88rem]">
      <div className="min-w-0 text-quiet">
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
      <PrinterControls printer={printer} plateCode={plateCode} open={open} onToggle={onToggle} panelId={panelId} />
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
