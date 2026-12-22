import { and, eq, isNull } from "drizzle-orm";

import type { PrinterLink } from "@server/bambu/link";
import { db } from "@server/db";
import { printers } from "@server/db/schema";

import type { PrinterState } from "@shared/printer-state";

import { linkConfigKey } from "./config";
import { makeLink, type AnyLink } from "./make";

export type { AnyLink, OtherLink } from "./make";

/** Keeps one live link per configured printer for the life of the server process. */
const monitor = {
  links: new Map<string, AnyLink>(),
  listeners: new Set<(printerId: string, state: PrinterState) => void>(),
};

const configOf = new Map<string, string>();

/** Open links for printers with full details; close or reopen ones that changed. */
export async function syncPrinterLinks() {
  const rows = await db.select().from(printers).where(isNull(printers.archivedAt));
  const seen = new Set<string>();
  for (const p of rows) {
    const key = linkConfigKey(p);
    if (!key) continue;
    seen.add(p.id);
    const existing = monitor.links.get(p.id);
    if (existing && configOf.get(p.id) === key) continue;
    existing?.stop();
    const link = makeLink(p);
    if (!link) continue;
    link.onChange((state) => {
      for (const listener of monitor.listeners) listener(p.id, state);
    });
    monitor.links.set(p.id, link);
    configOf.set(p.id, key);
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

export function getLink(printerId: string): AnyLink | null {
  return monitor.links.get(printerId) ?? null;
}

/** The link only when it is a Bambu one, for the things only Bambu printers do. */
export function getBambuLink(printerId: string): PrinterLink | null {
  const link = getLink(printerId);
  return link?.kind === "bambu" ? link : null;
}

export function printerStates(): Record<string, PrinterState> {
  return Object.fromEntries([...monitor.links].map(([id, link]) => [id, link.state]));
}

/** Called with every state change of every printer. */
export function onPrinterState(listener: (printerId: string, state: PrinterState) => void) {
  monitor.listeners.add(listener);
  return () => monitor.listeners.delete(listener);
}
