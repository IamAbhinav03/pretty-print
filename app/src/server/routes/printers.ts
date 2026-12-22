import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import { getLink, syncPrinterLinks } from "@server/bambu/monitor";
import { db } from "@server/db";
import { printers, type Printer } from "@server/db/schema";
import { announce } from "@server/events";
import { HttpError, adminOnly, body, idParam, notFound } from "@server/http";
import { bedOf, listPrinters } from "@server/plates";
import { SlicerError, listPresets } from "@server/slicer";
import type { PrintOptions, PrinterView } from "@shared/api";
import { FILAMENT_IDS } from "@shared/filaments";
import { BED_TYPES } from "@shared/print-settings";

/** The access code is write-only: screens learn whether one is saved, never what it is. */
function toView(p: Printer): PrinterView {
  return {
    id: p.id,
    name: p.name,
    model: p.model,
    bed: bedOf(p),
    bedType: p.bedType,
    host: p.host ?? "",
    serial: p.serial ?? "",
    hasAccessCode: Boolean(p.accessCode),
    configured: Boolean(p.host && p.serial && p.accessCode),
    live: getLink(p.id)?.state ?? null,
  };
}

const Details = z.object({
  host: z.string().trim().max(253).regex(/^$|^[a-zA-Z0-9.-]+$/, "An address like 192.168.1.40."),
  serial: z.string().trim().toUpperCase().regex(/^$|^[A-Z0-9]{8,20}$/, "8 to 20 letters and digits, from the printer's settings."),
  /** Empty means "keep the one saved". */
  accessCode: z.string().trim().regex(/^$|^[A-Za-z0-9]{6,12}$/, "The 8 characters under Settings, Network on the printer."),
  bedType: z.enum(BED_TYPES),
});

let options: Promise<PrintOptions> | null = null;

/** What each printer can print with, from the slicer's profiles. Asked for once; they only change with a rebuild. */
async function loadOptions(): Promise<PrintOptions> {
  const [rows, presets] = await Promise.all([listPrinters(), listPresets()]);
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    bed: bedOf(p),
    bedType: p.bedType,
    defaultProcess: p.defaultProcess,
    processes: presets.processes.filter((x) => x.compatiblePrinters.includes(p.machinePreset)).map((x) => x.name),
    filaments: presets.filaments
      .filter((x) => x.compatiblePrinters.includes(p.machinePreset) && FILAMENT_IDS.includes(x.filamentType ?? "") && !/support for/i.test(x.name))
      .map((x) => ({ name: x.name, type: x.filamentType!, mine: x.origin === "user" })),
  }));
}

export const printerRoutes = new Hono()
  .use(adminOnly)

  .get("/", async (c) => c.json((await listPrinters()).map(toView)))

  .get("/options", async (c) => {
    options ??= loadOptions();
    try {
      return c.json(await options);
    } catch (error) {
      options = null;
      throw new HttpError(502, error instanceof SlicerError ? error.message : "Could not load the printer profiles.");
    }
  })

  .put("/:id", async (c) => {
    const { host, serial, accessCode, bedType } = await body(c, Details);
    const [row] = await db
      .update(printers)
      .set({ host: host || null, serial: serial || null, bedType, ...(accessCode ? { accessCode } : {}) })
      .where(eq(printers.id, idParam(c)))
      .returning();
    if (!row) throw notFound();
    options = null;
    await syncPrinterLinks();
    announce("printers", "plates");
    return c.json(toView(row));
  })

  /** Forget the saved access code, for instance after it was reset on the printer. */
  .delete("/:id/access-code", async (c) => {
    const [row] = await db.update(printers).set({ accessCode: null }).where(eq(printers.id, idParam(c))).returning();
    if (!row) throw notFound();
    await syncPrinterLinks();
    announce("printers", "plates");
    return c.json(toView(row));
  });
