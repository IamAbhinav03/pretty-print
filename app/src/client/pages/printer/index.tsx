import { useId, useState } from "react";
import { Link, useParams } from "react-router";

import { usePrinters, useSavePrinter } from "@client/lib/api";
import { IdChip } from "@client/ui/badge";
import { Button, ButtonLink } from "@client/ui/button";
import { TextArea } from "@client/ui/fields";
import { EmptyState } from "@client/ui/scene";
import { Page } from "@client/ui/shell";
import { Switch } from "@client/ui/checkbox";
import { Fact, Skeleton } from "@client/ui/surface";
import { Tip } from "@client/ui/tabs";
import { PixelIcon } from "@client/ui/pixel/icons";
import type { PrinterView } from "@shared/api";
import { relativeTime } from "@shared/format";

import { ArtFloor, PrinterArt } from "../printers/art";
import { LiveCamera } from "../printers/camera";
import { PrinterControls } from "../printers/controls";
import { Help } from "../printers/help";
import { JobSection } from "../printers/job";
import { useMaintenance, usePrinterMenu } from "../printers/printer-menu";
import { SetUp, SetUpForm } from "../printers/set-up";
import { PrinterTag, drawingOf } from "../printers/status";
import { Temperatures } from "../printers/temps";
import { ControlsSection } from "../printers/toolhead";
import { Toolheads, Trays } from "../printers/trays";
import { jobShownOf, onlineOf } from "../printers/words";

const Heading = ({ children }: { children: string }) => <h3 className="m-0 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">{children}</h3>;

/** One printer: a big drawing (or its camera) on the left; its state, controls and connection on the right. */
export default function PrinterPage() {
  const { code = "" } = useParams();
  const printers = usePrinters();
  const printer = printers.data?.find((p) => p.code.toLowerCase() === code.toLowerCase());

  if (!printers.data) {
    return (
      <Page title="Printer" wide>
        <div className="grid gap-8 lg:grid-cols-2" aria-busy aria-label="Loading the printer">
          <Skeleton className="h-[360px]" />
          <Skeleton className="h-[360px]" />
        </div>
      </Page>
    );
  }
  if (!printer) {
    return (
      <Page title="Not here" wide>
        <div className="px px-card p-10">
          <EmptyState
            art="no-results"
            title="No such printer"
            action={
              <ButtonLink to="/printers" icon="printer">
                All printers
              </ButtonLink>
            }
          >
            {code} is not one of the printers. It may have been removed.
          </EmptyState>
        </div>
      </Page>
    );
  }
  return <Printer printer={printer} />;
}

function Printer({ printer }: { printer: PrinterView }) {
  const [settingUp, setSettingUp] = useState(false);
  const menu = usePrinterMenu(printer, { page: true, onSetUp: () => setSettingUp(true) });
  const shown = jobShownOf(printer);
  const plateCode = shown.kind === "now" ? shown.job.code : null;

  return (
    <Page
      title={printer.name}
      wide
      kicker={
        <Link to="/printers" className="inline-flex items-center gap-1.5 text-quiet no-underline hover:text-text">
          <PixelIcon name="back" size={12} />
          Printers
        </Link>
      }
    >
      <div {...menu} className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Left printer={printer} />
        <div className="flex min-w-0 flex-col gap-6">
          <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
            <div className="min-w-0">
              <p className="m-0 text-[0.98rem] text-quiet">
                {printer.model} <span className="text-faint">·</span> {printer.brand} <span className="text-faint">·</span> <span className="font-mono text-[0.9rem]">{printer.nozzle} mm</span>
              </p>
              <IdChip code={printer.code} className="mt-1.5" />
            </div>
            <PrinterTag printer={printer} />
          </header>

          {printer.maintenance.on && <MaintenanceBanner printer={printer} />}
          <Help printer={printer} />

          <JobSection printer={printer} />

          <Filament printer={printer} />

          {printer.configured && <Controls printer={printer} plateCode={plateCode} />}

          <MaintenanceSection printer={printer} />

          <Lan printer={printer} onChange={() => setSettingUp(true)} />
        </div>
      </div>
      <SetUp printer={printer} open={settingUp} onClose={() => setSettingUp(false)} />
    </Page>
  );
}

/** The big drawing, or the camera in its place once someone asks for it. */
function Left({ printer }: { printer: PrinterView }) {
  const [mode, setMode] = useState<"drawing" | "camera">("drawing");
  const camera = printer.configured;
  const cameraButton = (
    <Button size="s" kind={mode === "camera" ? "main" : "plain"} icon="eye" disabled={!camera} onClick={() => setMode("camera")}>
      Camera
    </Button>
  );
  return (
    <div className="flex flex-col gap-3 lg:sticky lg:top-6">
      <div className="ground px relative flex h-[320px] items-end justify-center overflow-hidden sm:h-[400px] lg:h-[430px]">
        <ArtFloor className="absolute inset-x-0 bottom-0 h-[24px] w-full" />
        <PrinterArt {...drawingOf(printer)} className="relative mb-[24px] !h-[260px] !w-[336px] sm:!h-[325px] sm:!w-[420px] lg:!h-[351px] lg:!w-[454px]" />
        {mode === "camera" && camera && <LiveCamera key={`${printer.code}-${printer.host}`} printer={printer} request={1} />}
      </div>
      <div className="flex items-center gap-2">
        <Button size="s" kind={mode === "drawing" ? "main" : "plain"} icon="printer" onClick={() => setMode("drawing")}>
          Drawing
        </Button>
        {camera ? (
          cameraButton
        ) : (
          <Tip text="Set up the printer's connection to watch it.">
            <span tabIndex={0}>{cameraButton}</span>
          </Tip>
        )}
      </div>
    </div>
  );
}

function MaintenanceBanner({ printer }: { printer: PrinterView }) {
  const maintenance = useMaintenance();
  const { since, note } = printer.maintenance;
  return (
    <div className="px flex flex-wrap items-start gap-3 bg-part-wash p-4 [--px-c:color-mix(in_srgb,var(--color-part)_50%,var(--color-part-wash))]">
      <PixelIcon name="warning" size={20} className="mt-px flex-none text-part-deep" />
      <div className="min-w-0 flex-1">
        <div className="font-bold">Under maintenance{since ? ` since ${relativeTime(since)}` : ""}</div>
        {note && <p className="m-0 mt-0.5 text-[0.9rem] text-quiet">{note}</p>}
      </div>
      <Button size="s" icon="check" busy={maintenance.pending && "Saving"} onClick={() => maintenance.set(printer, false)}>
        Back in service
      </Button>
    </div>
  );
}

/** What is loaded, and how hot it is. */
function Filament({ printer }: { printer: PrinterView }) {
  const online = onlineOf(printer.live);
  const toolheads = online?.toolheads ?? [];
  if (!online) return null;
  return (
    <section aria-label="Temperatures and filament" className="flex flex-col gap-4 border-t border-rule pt-4">
      <Heading>Temperatures</Heading>
      <Temperatures live={online} model={printer.model} className="-mt-2" />
      {toolheads.length > 0 ? <Toolheads toolheads={toolheads} /> : online.trays.length > 0 ? <Trays trays={online.trays} using={online.trayNow} /> : null}
    </section>
  );
}

function Controls({ printer, plateCode }: { printer: PrinterView; plateCode: string | null }) {
  const id = useId();
  const prusa = printer.link === "prusalink";
  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule pt-4 empty:hidden">
        <PrinterControls printer={printer} plateCode={plateCode} />
      </div>
      {prusa ? (
        <p className="m-0 flex items-center gap-2 text-[0.88rem] text-quiet">
          <PixelIcon name="info" size={14} className="flex-none text-link" />
          Prusa printers only take pause, resume and stop from here.
        </p>
      ) : (
        <ControlsSection printer={printer} id={id} />
      )}
    </>
  );
}

const NOTE_MAX = 300;

function MaintenanceSection({ printer }: { printer: PrinterView }) {
  const maintenance = useMaintenance();
  const on = printer.maintenance.on;
  const saved = printer.maintenance.note ?? "";
  const [note, setNote] = useState(saved);
  const changed = on && note.trim() !== saved;
  return (
    <section aria-label="Maintenance" className="flex flex-col gap-3 border-t border-rule pt-4">
      <Heading>Maintenance</Heading>
      <Switch on={on} onChange={(next) => maintenance.set(printer, next, next ? note : "")} label="Under maintenance" />
      <TextArea
        label="Note"
        optional
        rows={2}
        maxLength={NOTE_MAX}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="What is being done, or when it is back"
        hint={on ? "Shown on its page." : `Saved when you switch maintenance on. Up to ${NOTE_MAX} letters.`}
      />
      {changed && (
        <div>
          <Button size="s" icon="check" busy={maintenance.pending && "Saving"} onClick={() => maintenance.set(printer, true, note)}>
            Save note
          </Button>
        </div>
      )}
    </section>
  );
}

const NotSet = () => <span className="font-normal text-faint">Not set</span>;
const Mono = ({ children }: { children?: string | number | null }) => (children ? <span className="break-all font-mono text-[0.88rem]">{children}</span> : <NotSet />);
const Saved = ({ yes }: { yes: boolean }) =>
  yes ? (
    <span className="inline-flex items-center gap-1.5">
      <PixelIcon name="lock" size={12} className="text-done-deep" />
      Saved
    </span>
  ) : (
    <NotSet />
  );

function Lan({ printer, onChange }: { printer: PrinterView; onChange: () => void }) {
  const save = useSavePrinter();
  const id = useId();
  const none = printer.link === "none";
  const inline = !printer.configured && !none;
  return (
    <section aria-label="LAN details" className="flex flex-col gap-3 border-t border-rule pt-4">
      <div className="flex items-center justify-between gap-3">
        <Heading>LAN details</Heading>
        {!inline && !none && (
          <Button size="s" icon="pencil" onClick={onChange}>
            Change
          </Button>
        )}
      </div>
      {none ? (
        <p className="m-0 text-[0.9rem] text-quiet">Not connected: download G-code from plate pages.</p>
      ) : inline ? (
        <SetUpForm id={id} printer={printer} save={save} onDone={() => save.reset()} inline />
      ) : (
        <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-3.5">
          <Fact label="Address">
            <Mono>{printer.host}</Mono>
          </Fact>
          {printer.link === "bambu" && (
            <>
              <Fact label="Serial number">
                <Mono>{printer.serial}</Mono>
              </Fact>
              <Fact label="Access code">
                <Saved yes={printer.hasAccessCode} />
              </Fact>
              <Fact label="Plate type">{printer.bedType || <NotSet />}</Fact>
            </>
          )}
          {printer.link === "moonraker" && (
            <>
              <Fact label="Port">
                <Mono>{printer.port ?? 7125}</Mono>
              </Fact>
              <Fact label="API key">
                <Saved yes={printer.hasApiKey} />
              </Fact>
              <Fact label="Camera">{printer.cameraUrl ? <Mono>{printer.cameraUrl}</Mono> : <span className="font-normal text-faint">Found automatically</span>}</Fact>
            </>
          )}
          {printer.link === "prusalink" && (
            <>
              <Fact label="Password">
                <Saved yes={printer.hasApiKey} />
              </Fact>
              <Fact label="Camera">{printer.cameraUrl ? <Mono>{printer.cameraUrl}</Mono> : <NotSet />}</Fact>
            </>
          )}
        </dl>
      )}
    </section>
  );
}
