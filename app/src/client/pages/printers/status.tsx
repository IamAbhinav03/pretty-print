import type { ComponentProps } from "react";

import { Badge, Tag } from "@client/ui/badge";
import { PercentBar } from "@client/ui/progress";
import type { PrinterView } from "@shared/api";

import type { PrinterArt, Spool } from "./art";
import { slotsOf } from "./art";
import { onPrinter, onlineOf, readingOf, type Doing } from "./words";

/** What the drawing of a printer is told, from what it says over the LAN (or, when it is silent, our record of the plate on it). */
export function drawingOf(printer: PrinterView): Pick<ComponentProps<typeof PrinterArt>, "look" | "accent" | "bed" | "doing" | "on" | "percent" | "thread" | "slots" | "spools" | "unplugged"> {
  const reading = readingOf(printer);
  const online = onlineOf(printer.live);
  const using = online?.trays.find((t) => t.index === online.trayNow);
  const plate = onPrinter(printer.job) ? printer.job : null;
  const printerBusy = reading.doing === "printing" || reading.doing === "paused";
  const doing: Doing = !online && plate ? (plate.status === "sending" ? "idle" : "printing") : reading.doing;
  const percent = (printerBusy ? online?.percent : plate?.progress?.percent) ?? 0;
  const spools: Array<Spool | null> | undefined = online?.toolheads?.map((t) => (t.filament ? { colour: t.filament.colour, remain: null } : null));
  return {
    look: printer.look,
    accent: printer.accent,
    bed: printer.bed,
    doing,
    on: reading.on,
    percent,
    thread: using?.colour ?? plate?.colourHex ?? null,
    slots: slotsOf(online?.trays, using),
    spools,
    unplugged: !printer.configured,
  };
}

/** The one word that says where a printer stands, and how far along a print is. */
export function tagOf(printer: PrinterView) {
  const online = onlineOf(printer.live);
  const state = online?.gcodeState ?? "";
  const plate = onPrinter(printer.job) ? printer.job : null;
  const percent = Math.round((online ? online.percent : plate?.progress?.percent) ?? 0);
  if (printer.maintenance.on) return { kind: "maintenance" as const, words: "Under maintenance" };
  if (["RUNNING", "PREPARE", "SLICING"].includes(state) || (!online && plate && plate.status === "printing")) return { kind: "printing" as const, words: `Printing ${percent}%`, percent };
  if (state === "PAUSE") return { kind: "paused" as const, words: `Paused ${percent}%`, percent };
  if (!printer.configured) return { kind: "unset" as const, words: "Not set up" };
  if (online) return { kind: "ready" as const, words: "Ready" };
  if (!printer.live || printer.live.connection === "connecting") return { kind: "connecting" as const, words: "Connecting" };
  return { kind: "offline" as const, words: "Offline" };
}

/** One tag for a printer, with a thin bar under it while it prints. */
export function PrinterTag({ printer, className = "" }: { printer: PrinterView; className?: string }) {
  const tag = tagOf(printer);
  const bar = tag.kind === "printing" || tag.kind === "paused" ? tag.percent : null;
  return (
    <span aria-live="polite" className={`flex min-w-0 flex-col items-start gap-1.5 ${bar !== null ? "w-full max-w-[11rem]" : ""} ${className}`}>
      {tag.kind === "maintenance" ? (
        <Badge tone="part" icon="warning">
          {tag.words}
        </Badge>
      ) : tag.kind === "printing" ? (
        <Badge tone="run" live>
          {tag.words}
        </Badge>
      ) : tag.kind === "paused" ? (
        <Badge tone="plan" icon="pause">
          {tag.words}
        </Badge>
      ) : tag.kind === "ready" ? (
        <Badge tone="done">{tag.words}</Badge>
      ) : tag.kind === "offline" ? (
        <Badge tone="off" icon="minus">
          {tag.words}
        </Badge>
      ) : tag.kind === "connecting" ? (
        <Badge tone="wait" live>
          {tag.words}
        </Badge>
      ) : (
        <Tag>{tag.words}</Tag>
      )}
      {bar !== null && <PercentBar percent={bar} className="!h-[8px] w-full" />}
    </span>
  );
}
