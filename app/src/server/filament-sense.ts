import { eq, isNull } from "drizzle-orm";

import { db } from "@server/db";
import { printers, type Printer } from "@server/db/schema";
import { clearOptions } from "@server/options-cache";
import { announce } from "@server/events";
import { onPrinterState } from "@server/links/monitor";
import { senseFilament } from "@server/filament-sense-rules";

export { reportsFilamentOf, senseFilament } from "@server/filament-sense-rules";

/*
 * Does a printer say what filament is loaded? Bambus do (AMS trays, spools). A
 * Klipper printer does when its toolheads carry filament set on the printer
 * (the Snapmaker U1). That cannot change without setting it up again, so it is
 * worked out once, from the first full report, and kept.
 */

/** Printers still to be looked at: id → link. Filled at start and whenever one is set up again. */
const pending = new Map<string, string>();

export async function startFilamentSense() {
  const rows = await db.select({ id: printers.id, link: printers.link }).from(printers).where(isNull(printers.reportsFilament));
  for (const r of rows) pending.set(r.id, r.link);
  onPrinterState((printerId, state) => {
    const link = pending.get(printerId);
    if (link === undefined) return;
    const answer = senseFilament(link, state);
    if (answer === null) return;
    pending.delete(printerId);
    void db
      .update(printers)
      .set({ reportsFilament: answer })
      .where(eq(printers.id, printerId))
      .then(() => {
        clearOptions();
        announce("printers", "profiles");
      })
      .catch((error) => console.error(`[filament-sense] ${printerId}:`, error));
  });
}

/** After a set-up change: look again at its next full report. */
export function senseAgain(printer: Pick<Printer, "id" | "link">) {
  pending.set(printer.id, printer.link);
}
