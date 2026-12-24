import type { OutsideRunView, PrintEnd, PrinterJobView, PrinterView } from "@shared/api";
import type { AmsTray, PrinterState } from "@shared/printer-state";
import type { IconName } from "@client/ui/pixel/icons";
import type { Tone } from "@client/ui/status";

/*
 * What a printer is up to, in words, from what it last said over the LAN.
 * Ported from the v1 printers page; the drawing and the badge both read it.
 */

/** What the drawing shows. */
export type Doing = "unknown" | "connecting" | "asleep" | "idle" | "printing" | "paused" | "finished" | "trouble";

export type Reading = {
  doing: Doing;
  /** The badge's word. */
  words: string;
  tone: Tone;
  /** The badge's dot blinks. */
  live?: boolean;
  /** Its light is on: it is answering. */
  on: boolean;
};

const PRINTING = new Set(["RUNNING", "PREPARE", "SLICING"]);

export function readingOf({ configured, live }: Pick<PrinterView, "configured" | "live">): Reading {
  if (!configured) return { doing: "unknown", words: "Not set up", tone: "off", on: false };
  if (!live || live.connection === "connecting")
    return {
      doing: "connecting",
      words: "Connecting",
      tone: "wait",
      live: true,
      on: false,
    };
  if (live.connection === "error")
    return {
      doing: "trouble",
      words: "Can't connect",
      tone: "back",
      on: false,
    };
  if (live.connection === "offline") return { doing: "asleep", words: "Offline", tone: "off", on: false };
  const state = live.gcodeState ?? "IDLE";
  if (PRINTING.has(state))
    return {
      doing: "printing",
      words: state === "PREPARE" ? "Warming up" : "Printing",
      tone: "run",
      live: true,
      on: true,
    };
  if (state === "PAUSE") return { doing: "paused", words: "Paused", tone: "plan", on: true };
  if (state === "FAILED")
    return {
      doing: "trouble",
      words: "Last print stopped",
      tone: "back",
      on: true,
    };
  if (state === "FINISH") return { doing: "finished", words: "Finished", tone: "done", on: true };
  return { doing: "idle", words: "Ready", tone: "done", on: true };
}

/** Online and answering: what it says can be trusted. */
export const onlineOf = (live: PrinterState | null) => (live?.connection === "online" ? live : null);

/** Its job is still on the printer: sending or printing, by our own record. */
export const onPrinter = (job: PrinterJobView | null): job is PrinterJobView => job !== null && job.ended === null;

/** What the card's job section shows. */
export type JobShown =
  /** Our plate, on the printer now. `live`: the printer itself is saying how far along it is. */
  | { kind: "now"; job: PrinterJobView; live: boolean }
  /** A print started on the printer or from Bambu Studio, not one of our plates. */
  | { kind: "other" }
  /** The last plate it printed. */
  | { kind: "last"; job: PrinterJobView }
  /** The last print started on the printer itself, newer than the last plate. */
  | { kind: "outside"; run: OutsideRunView }
  /** It has printed nothing yet. */
  | { kind: "none" };

const RUNNING = new Set(["RUNNING", "PREPARE", "SLICING", "PAUSE"]);

/**
 * The printer's own word first: while it runs something, that is what shows,
 * and it is our plate only if its task name is the plate's. Otherwise our
 * record: the plate on it (progress as last saved), or the last one.
 */
export function jobShownOf({ live, job, lastOutside }: Pick<PrinterView, "live" | "job"> & { lastOutside?: OutsideRunView | null }): JobShown {
  const online = onlineOf(live);
  // When it was sent, read before onPrinter() narrows `job` away.
  const plateAt = job ? Date.parse(job.sentAt ?? job.finishedAt ?? "") || 0 : 0;
  if (online && RUNNING.has(online.gcodeState ?? "")) {
    return onPrinter(job) && online.subtask === (job.taskName ?? job.code) ? { kind: "now", job, live: true } : { kind: "other" };
  }
  if (onPrinter(job)) return { kind: "now", job, live: false };
  // Whichever was started last: our plate, or a print started on the printer.
  if (lastOutside && (!job || Date.parse(lastOutside.startedAt) > plateAt)) return { kind: "outside", run: lastOutside };
  return job ? { kind: "last", job } : { kind: "none" };
}

/** How the last print ended, as its sticker says it. */
export const ENDED: Record<PrintEnd, { word: string; tone: Tone; icon: IconName }> = {
  printed: { word: "Printed", tone: "done", icon: "check" },
  failed: { word: "Failed", tone: "fail", icon: "x" },
  cancelled: { word: "Cancelled", tone: "off", icon: "stop" },
};

/** How long a print took, from sending it to it ending, in seconds; null when either is not known. */
export function tookOf(job: Pick<PrinterJobView, "sentAt" | "finishedAt">): number | null {
  if (!job.sentAt || !job.finishedAt) return null;
  const seconds = (Date.parse(job.finishedAt) - Date.parse(job.sentAt)) / 1000;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

/** Free to start a print: what "send" needs. */
export const isFree = (live: PrinterView["live"]) => live?.connection === "online" && ["IDLE", "FINISH", "FAILED"].includes(live.gcodeState ?? "IDLE");

/** "A1", "HT1", "Outside", or which outside spool. */
export function slotName(tray: AmsTray, trays: AmsTray[]) {
  if (tray.unit < 0) {
    if (trays.filter((t) => t.unit < 0).length < 2) return "Outside";
    return tray.index === 254 ? "Outside L" : "Outside R";
  }
  if (tray.unit >= 128) return `HT${tray.unit - 127}`;
  return `${String.fromCharCode(65 + tray.unit)}${tray.slot + 1}`;
}

/** 95 → "1 h 35 min left" */
export function minutesLeft(minutes: number | null | undefined) {
  if (minutes == null) return null;
  if (minutes < 1) return "Almost done";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${[h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ")} left`;
}

/** What is missing before it can be reached, as a list: "an address and a serial number". */
export function missingOf(p: Pick<PrinterView, "host" | "serial" | "hasAccessCode" | "link">) {
  const gaps = [!p.host && "an address", p.link === "bambu" && !p.serial && "a serial number", p.link === "bambu" && !p.hasAccessCode && "an access code"].filter(Boolean) as string[];
  if (gaps.length < 2) return gaps.join("");
  return `${gaps.slice(0, -1).join(", ")} and ${gaps.at(-1)}`;
}

export const DEVELOPER_MODE =
  "It can be watched but not told to print, because Developer Mode is off. On the printer, open Settings, then Network, and turn on LAN Only Mode, then Developer Mode.";

/** "1 printing, 1 ready", or why there is nothing to say. */
export function summaryOf(printers: PrinterView[], busy: (p: PrinterView) => boolean) {
  if (printers.length === 0) return "No printers yet.";
  const configured = printers.filter((p) => p.configured);
  if (configured.length === 0) {
    const who = printers.length === 1 ? "The printer is" : printers.length === 2 ? "Neither printer is" : "None of the printers is";
    return `${who} connected yet. Until they are, plates are downloaded and started on the printer by hand.`;
  }
  const count = (word: string, which: (p: PrinterView) => boolean) => ({
    word,
    n: printers.filter(which).length,
  });
  const state = (p: PrinterView) => onlineOf(p.live)?.gcodeState ?? "";
  const parts = [
    count("printing", (p) => busy(p) && state(p) !== "PAUSE"),
    count("paused", (p) => state(p) === "PAUSE"),
    count("ready", (p) => !busy(p) && isFree(p.live)),
    count("connecting", (p) => p.configured && (!p.live || p.live.connection === "connecting")),
    count("offline", (p) => p.configured && p.live?.connection === "offline"),
    count("can't connect", (p) => p.configured && p.live?.connection === "error"),
    count("not set up", (p) => !p.configured),
  ];
  return `${parts
    .filter(({ n }) => n > 0)
    .map(({ word, n }) => `${n} ${word}`)
    .join(", ")}.`;
}


export { alertsOf } from "@shared/printer-state";
