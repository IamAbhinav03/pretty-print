import { and, eq, isNull } from "drizzle-orm";

import { db } from "@server/db";
import { printers } from "@server/db/schema";

import type { PrinterState } from "@shared/printer-state";

import { PrinterLink } from "./link";

/** Keeps one live link per configured printer for the life of the server process. */
const monitor = {
  links: new Map<string, PrinterLink>(),
  listeners: new Set<(printerId: string, state: PrinterState) => void>(),
};

const key = (p: { host: string; serial: string; accessCode: string }) => `${p.host}|${p.serial}|${p.accessCode}`;
const configOf = new Map<string, string>();

/** Open links for printers with full details; close or reopen ones that changed. */
export async function syncPrinterLinks() {
  const rows = await db.select().from(printers).where(and(eq(printers.link, "bambu"), isNull(printers.archivedAt)));
  const seen = new Set<string>();
  for (const p of rows) {
    if (!p.host || !p.serial || !p.accessCode) continue;
    const config = { host: p.host, serial: p.serial, accessCode: p.accessCode };
    seen.add(p.id);
    const existing = monitor.links.get(p.id);
    if (existing && configOf.get(p.id) === key(config)) continue;
    existing?.stop();
    const link = new PrinterLink(config);
    link.onChange((state) => {
      for (const listener of monitor.listeners) listener(p.id, state);
    });
    monitor.links.set(p.id, link);
    configOf.set(p.id, key(config));
    link.start();
  }
  for (const [id, link] of monitor.links) {
    if (!seen.has(id)) {
      link.stop();
      monitor.links.delete(id);
      configOf.delete(id);
    }
  }
}

export function getLink(printerId: string): PrinterLink | null {
  return monitor.links.get(printerId) ?? null;
}

export function printerStates(): Record<string, PrinterState> {
  return Object.fromEntries([...monitor.links].map(([id, link]) => [id, link.state]));
}

/** Called with every state change of every printer. */
export function onPrinterState(listener: (printerId: string, state: PrinterState) => void) {
  monitor.listeners.add(listener);
  return () => monitor.listeners.delete(listener);
}
