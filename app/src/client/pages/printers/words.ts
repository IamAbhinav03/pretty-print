import type { PrinterView } from "@shared/api";
import type { AmsTray } from "@shared/printer-state";

/** What a printer is up to, as its drawing shows it. */
export type Doing = "unknown" | "asleep" | "idle" | "printing" | "paused" | "finished" | "trouble";

const PRINTING = new Set(["RUNNING", "PREPARE", "SLICING"]);

/** What it is up to, in words. */
export function doingOf({ configured, live }: Pick<PrinterView, "configured" | "live">): { doing: Doing; words: string; more?: string } {
  if (!configured) return { doing: "unknown", words: "Not set up yet", more: "Plates for it can be downloaded and printed by hand." };
  if (!live || live.connection === "connecting") return { doing: "asleep", words: "Connecting" };
  if (live.connection === "error") return { doing: "trouble", words: "Cannot connect", more: live.error ?? undefined };
  if (live.connection === "offline") return { doing: "asleep", words: "Not answering", more: "Is it switched on?" };
  const state = live.gcodeState ?? "IDLE";
  if (PRINTING.has(state)) return { doing: "printing", words: state === "PREPARE" ? "Warming up" : "Printing" };
  if (state === "PAUSE") return { doing: "paused", words: "Paused" };
  if (state === "FAILED") return { doing: "trouble", words: "The last print stopped", more: "It is free for the next one." };
  if (state === "FINISH") return { doing: "finished", words: "Finished", more: "Take the print off the bed." };
  return { doing: "idle", words: "Ready to print" };
}

/** Free to start a print: what "send" needs. */
export const isFree = (live: PrinterView["live"]) => live?.connection === "online" && ["IDLE", "FINISH", "FAILED"].includes(live.gcodeState ?? "IDLE");

/** "A1", "HT1", or which outside spool. */
export function slotName(tray: AmsTray, trays: AmsTray[]) {
  if (tray.unit < 0) {
    if (trays.filter((t) => t.unit < 0).length < 2) return "outside spool";
    return tray.index === 254 ? "left outside spool" : "right outside spool";
  }
  if (tray.unit >= 128) return `slot HT${tray.unit - 127}`;
  return `slot ${String.fromCharCode(65 + tray.unit)}${tray.slot + 1}`;
}

/** 95 → "1 h 35 min" */
export function minutesLeft(minutes: number | null | undefined) {
  if (minutes == null) return null;
  if (minutes < 1) return "Almost done";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${[h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ")} left`;
}

export const DEVELOPER_MODE = "It can be watched but not told to print, because Developer Mode is off. On the printer, open Settings, then Network. Turn on LAN Only Mode, then Developer Mode.";
