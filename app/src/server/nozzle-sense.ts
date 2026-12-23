import { eq, isNull } from "drizzle-orm";

import { db } from "@server/db";
import { printers } from "@server/db/schema";
import { clearOptions } from "@server/options-cache";
import { announce } from "@server/events";
import { onPrinterState } from "@server/links/monitor";
import { senseNozzle } from "@shared/nozzle-sizes";

/*
 * Does a printer say what nozzle is on? A Bambu does; a Klipper toolchanger does when its toolheads carry a
 * size (the Snapmaker U1). That cannot change without setting it up again, so it is worked out once, from the
 * first full report, and kept (as filament-sense.ts does for filament).
 */

/** Printers still to be looked at: id → link. */
const pending = new Map<string, string>();

export async function startNozzleSense() {
  const rows = await db.select({ id: printers.id, link: printers.link }).from(printers).where(isNull(printers.reportsNozzle));
  for (const r of rows) pending.set(r.id, r.link);
  onPrinterState((printerId, state) => {
    const link = pending.get(printerId);
    if (link === undefined) return;
    const answer = senseNozzle(link, state);
    if (answer === null) return;
    pending.delete(printerId);
    void db
      .update(printers)
      .set({ reportsNozzle: answer })
      .where(eq(printers.id, printerId))
      .then(() => {
        clearOptions();
        announce("printers");
      })
      .catch((error) => console.error(`[nozzle-sense] ${printerId}:`, error));
  });
}

/** After a set-up change: look again at its next full report. */
export function senseNozzleAgain(printer: { id: string; link: string }) {
  pending.set(printer.id, printer.link);
}
