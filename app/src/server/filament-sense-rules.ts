import type { PrinterState } from "@shared/printer-state";

/** The saved answer; before there is one, Bambus are taken to and others not. */
export function reportsFilamentOf(printer: { link: string; reportsFilament: boolean | null }): boolean {
  return printer.reportsFilament ?? printer.link === "bambu";
}

/** What one full report says, or null when it is too early to tell. */
export function senseFilament(link: string, state: PrinterState): boolean | null {
  if (link === "bambu") return true;
  if (state.connection !== "online" || state.lastReportAt === null) return null;
  return (state.toolheads ?? []).some((h) => Boolean(h.filament?.type)) || state.trays.some((t) => Boolean(t.type));
}
