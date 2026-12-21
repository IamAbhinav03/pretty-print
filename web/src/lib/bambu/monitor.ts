import "server-only";

import { db } from "@/lib/db";
import { printers } from "@/lib/db/schema";

import { PrinterLink, type PrinterState } from "./link";

/**
 * Keeps one live link per configured printer for the life of the server
 * process. Lives on globalThis so dev reloads do not open duplicate
 * sessions (the printers allow only a few).
 */
type Monitor = { links: Map<number, PrinterLink>; listeners: Set<(printerId: number, state: PrinterState) => void> };

const store = globalThis as unknown as { __ppMonitor?: Monitor };
const monitor: Monitor = (store.__ppMonitor ??= { links: new Map(), listeners: new Set() });

const key = (p: { host: string; serial: string; accessCode: string }) => `${p.host}|${p.serial}|${p.accessCode}`;
const configOf = new Map<number, string>();

/** Open links for printers with full details; close or reopen ones that changed. */
export async function syncPrinterLinks() {
  const rows = await db.select().from(printers);
  const seen = new Set<number>();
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

export function getLink(printerId: number): PrinterLink | null {
  return monitor.links.get(printerId) ?? null;
}

export function printerStates(): Record<number, PrinterState> {
  return Object.fromEntries([...monitor.links].map(([id, link]) => [id, link.state]));
}

/** Called with every state change of every printer. */
export function onPrinterState(listener: (printerId: number, state: PrinterState) => void) {
  monitor.listeners.add(listener);
  return () => monitor.listeners.delete(listener);
}
