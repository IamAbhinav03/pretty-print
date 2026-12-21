"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { controlPrint, sendPlate } from "@/app/actions/send";
import { AmsTrays, DeveloperModeNote, PrinterLive, trayLabel } from "@/components/printer-live";
import { Button, Panel, ProgressBar, useToast } from "@/components/ui";
import { usePrinterStates } from "@/components/use-printer-states";
import { bestTray, trayWarning } from "@/lib/bambu/match";
import type { PlateStatus } from "@/lib/db/schema";
import { formatDuration } from "@/lib/format";

const IDLE = new Set(["IDLE", "FINISH", "FAILED"]);

/**
 * Sending a ready plate, and following it once it is on the printer. All of
 * it reads the printer's live state, so what you pick from is what is
 * actually loaded right now.
 */
export function SendPanel({
  plateId,
  status,
  taskName,
  printerId,
  printerName,
  configured,
  material,
  colourHex,
}: {
  plateId: number;
  status: PlateStatus;
  taskName: string | null;
  printerId: number;
  printerName: string;
  configured: boolean;
  material: string;
  colourHex: string;
}) {
  const { toast } = useToast();
  const router = useRouter();
  const states = usePrinterStates(2500);
  const live = states[printerId];
  // null until the admin picks a tray; until then the suggestion stands.
  const [picked, setPicked] = useState<number | null>(null);
  const [bedLevelling, setBedLevelling] = useState(true);
  const [flowCali, setFlowCali] = useState(false);
  const [timelapse, setTimelapse] = useState(false);
  const [pending, startTransition] = useTransition();

  const trays = live?.trays ?? [];
  const suggested = bestTray(trays, material, colourHex);
  const tray = picked ?? suggested?.index ?? null;

  // Once on the printer, refresh the page as the tracker moves the plate along.
  const ours = live?.subtask && taskName && live.subtask === taskName;
  useEffect(() => {
    if (status === "sending" || status === "printing") {
      const t = setInterval(() => router.refresh(), 5000);
      return () => clearInterval(t);
    }
  }, [status, router]);

  if (!configured) {
    return (
      <Panel tone="cream" title={`Send to the ${printerName}`} shadow="md">
        <p className="m-0 text-[15px] leading-[1.5] text-ink-2">
          Add the {printerName}&apos;s IP address, serial and access code on the Printers page to send plates straight to it.
        </p>
      </Panel>
    );
  }

  if (status === "sending" || status === "printing") {
    const busy = live?.gcodeState === "RUNNING" || live?.gcodeState === "PREPARE";
    const paused = live?.gcodeState === "PAUSE";
    return (
      <Panel tone="sun" title={status === "sending" ? `Sending to the ${printerName}` : `Printing on the ${printerName}`} shadow="md">
        {ours && live ? (
          <div className="flex flex-col gap-[12px]">
            <ProgressBar value={(live.percent ?? 0) / 100} label={paused ? "Paused" : "Progress"} showValue />
            <p className="m-0 font-mono text-[12.5px] uppercase tracking-[0.06em] text-ink-2">
              Layer {live.layer ?? "—"} of {live.totalLayers ?? "—"} · {live.remainingMinutes != null ? `${formatDuration(live.remainingMinutes * 60)} left` : "time left unknown"} · nozzle{" "}
              {live.nozzleTemp != null ? Math.round(live.nozzleTemp) : "—"}°
            </p>
            <div className="flex flex-wrap gap-[10px]">
              {busy && (
                <Button variant="ghost" size="sm" disabled={pending} onClick={() => control("pause")}>
                  Pause
                </Button>
              )}
              {paused && (
                <Button variant="ghost" size="sm" disabled={pending} onClick={() => control("resume")}>
                  Resume
                </Button>
              )}
              <Button
                variant="quiet"
                size="sm"
                disabled={pending}
                onClick={() => window.confirm("Stop this print? It cannot be resumed.") && control("stop")}
              >
                Stop print
              </Button>
            </div>
          </div>
        ) : (
          <p className="m-0 text-[15px] text-ink-2">Waiting for the printer to pick it up…</p>
        )}
      </Panel>
    );
  }

  if (status !== "ready") return null;

  const online = live?.connection === "online";
  const idle = online && IDLE.has(live?.gcodeState ?? "IDLE");
  const chosen = trays.find((t) => t.index === tray) ?? null;
  const warning = trayWarning(chosen, material, colourHex);

  function send() {
    startTransition(async () => {
      const result = await sendPlate({ plateId, amsTray: tray, bedLevelling, flowCali, timelapse });
      if (!result.ok) toast(result.error, { tone: "error" });
      else {
        toast(`Sent to the ${printerName}.`, { tone: "good" });
        router.refresh();
      }
    });
  }

  function control(action: "pause" | "resume" | "stop") {
    startTransition(async () => {
      const result = await controlPrint({ plateId, action });
      toast(result.ok ? { pause: "Pausing…", resume: "Resuming…", stop: "Stopping the print." }[action] : result.error, {
        tone: result.ok ? "info" : "error",
      });
    });
  }

  return (
    <Panel tone="mint" title={`Send to the ${printerName}`} shadow="md">
      {!live || !online ? (
        live ? <PrinterLive state={live} /> : <p className="m-0 text-[15px] text-ink-2">Connecting to the printer…</p>
      ) : (
        <div className="flex flex-col gap-[16px]">
          {!idle && <PrinterLive state={live} />}
          {idle && live.commandsAllowed === false && <DeveloperModeNote />}
          {trays.length > 0 ? (
            <div>
              <p className="m-0 mb-[8px] font-mono text-[12px] font-bold uppercase tracking-[0.1em] text-ink-2">
                Print from {suggested ? `(suggested: ${trayLabel(suggested, trays)})` : ""}
              </p>
              <AmsTrays
                trays={trays}
                active={live.trayNow}
                selected={tray}
                onSelect={setPicked}
              />
              {!suggested && <p className="m-0 mt-[8px] text-[14px] text-cherry-dk">No {material} is loaded. Load it, or pick a tray anyway.</p>}
              {warning && <p className="m-0 mt-[8px] text-[14px] text-cherry-dk">{warning}</p>}
            </div>
          ) : (
            <p className="m-0 text-[14.5px] text-ink-2">No AMS reported: it prints from the external spool.</p>
          )}
          <p className="m-0 text-[13.5px] leading-[1.45] text-ink-3">
            The file goes to the USB drive in the printer, so keep one plugged in.
          </p>

          <div className="flex flex-wrap gap-x-[20px] gap-y-[8px] text-[14.5px]">
            <Toggle checked={bedLevelling} onChange={setBedLevelling} label="Bed levelling" />
            <Toggle checked={flowCali} onChange={setFlowCali} label="Flow calibration" />
            <Toggle checked={timelapse} onChange={setTimelapse} label="Timelapse" />
          </div>

          <div className="flex flex-wrap items-center gap-[12px]">
            <Button size="lg" onClick={send} disabled={pending || !idle || live.commandsAllowed === false || (trays.length > 0 && tray == null)}>
              {pending ? "Sending…" : `Print on the ${printerName}`}
            </Button>
            {!idle && <span className="text-[14px] text-ink-2">The printer is busy. Wait for it to finish.</span>}
          </div>
        </div>
      )}
    </Panel>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-[8px] text-ink">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-[18px] w-[18px] accent-cherry-dk" />
      {label}
    </label>
  );
}
