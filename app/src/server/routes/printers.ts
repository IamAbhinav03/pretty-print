import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import { CameraError, mjpegResponse, openCamera, type CameraTarget } from "@server/bambu/camera";
import { cameraKindOf, rtspUrlOf } from "@server/bambu/camera-frames";
import { markStoppedPlate } from "@server/bambu/controls";
import { getLink, syncPrinterLinks } from "@server/bambu/monitor";
import { sendCommand } from "@server/bambu/send";
import { ToolheadBody, goHome, moveToolhead } from "@server/bambu/toolhead";
import { db } from "@server/db";
import { printers, type Printer } from "@server/db/schema";
import { announce } from "@server/events";
import { HttpError, adminOnly, body, notFound } from "@server/http";
import { normaliseCode } from "@server/ids";
import { bedOf, listPrinters } from "@server/plates";
import { printerJobs } from "@server/printer-jobs";
import { SlicerError, listPresets } from "@server/slicer";
import type { PrintOptions, PrinterInput, PrinterJobView, PrinterView } from "@shared/api";
import { FILAMENT_IDS } from "@shared/filaments";
import { BED_TYPES } from "@shared/print-settings";
import { PRINTER_ACTIONS, controlProblem, toolheadProblem, type PrinterControlInput } from "@shared/printer-controls";

/** The access code is write-only: screens learn whether one is saved, never what it is. */
function toView(p: Printer, job: PrinterJobView | null): PrinterView {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    model: p.model,
    bed: bedOf(p),
    bedType: p.bedType,
    host: p.host ?? "",
    serial: p.serial ?? "",
    hasAccessCode: Boolean(p.accessCode),
    configured: Boolean(p.host && p.serial && p.accessCode),
    live: getLink(p.id)?.state ?? null,
    job,
  };
}

/** One printer as the page shows it, with its job. */
const viewOf = async (p: Printer) => toView(p, (await printerJobs([p.id])).get(p.id) ?? null);

const Details = z.object({
  host: z.string().trim().max(253).regex(/^$|^[a-zA-Z0-9.-]+$/, "An address like 192.168.1.40."),
  serial: z.string().trim().toUpperCase().regex(/^$|^[A-Z0-9]{8,20}$/, "8 to 20 letters and digits, from the printer's settings."),
  /** Empty means "keep the one saved". */
  accessCode: z.string().trim().regex(/^$|^[A-Za-z0-9]{6,12}$/, "The 8 characters under Settings, Network on the printer."),
  bedType: z.enum(BED_TYPES),
}) satisfies z.ZodType<PrinterInput, unknown>;

const Control = z.object({ action: z.enum(PRINTER_ACTIONS) }) satisfies z.ZodType<PrinterControlInput, unknown>;

let options: Promise<PrintOptions> | null = null;

const LIVEVIEW_OFF = "Its camera is off for the network. On the printer's screen, open Settings, then Network, and turn on LAN Only Liveview.";

/** How to reach a printer's camera, or why it can't be. */
function cameraOf(p: Printer): CameraTarget {
  if (!p.host || !p.accessCode) throw new HttpError(409, "Add the printer's address and access code first.");
  const link = getLink(p.id);
  if (link?.state.connection === "offline") throw new HttpError(502, "The printer is not answering, so its camera can't be reached.");
  if (link?.state.connection === "error") throw new HttpError(502, link.state.error ?? "Can't connect to the printer.");
  const kind = cameraKindOf(p.model);
  if (kind === "chamber") return { id: p.id, kind, host: p.host, accessCode: p.accessCode };
  const url = rtspUrlOf(link?.liveviewUrl, p.host, p.accessCode);
  if (!url) throw new HttpError(409, LIVEVIEW_OFF);
  return { id: p.id, kind, host: p.host, accessCode: p.accessCode, url };
}

/** What each printer can print with, from the slicer's profiles. Asked for once; they only change with a rebuild. */
async function loadOptions(): Promise<PrintOptions> {
  const [rows, presets] = await Promise.all([listPrinters(), listPresets()]);
  return rows.map((p) => ({
    id: p.id,
    code: p.code,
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

  .get("/", async (c) => {
    const [rows, jobs] = await Promise.all([listPrinters(), printerJobs()]);
    return c.json(rows.map((p) => toView(p, jobs.get(p.id) ?? null)));
  })

  .get("/options", async (c) => {
    options ??= loadOptions();
    try {
      return c.json(await options);
    } catch (error) {
      options = null;
      throw new HttpError(502, error instanceof SlicerError ? error.message : "Could not load the printer profiles.");
    }
  })

  .put("/:code", async (c) => {
    const { host, serial, accessCode, bedType } = await body(c, Details);
    const [row] = await db
      .update(printers)
      .set({ host: host || null, serial: serial || null, bedType, ...(accessCode ? { accessCode } : {}) })
      .where(eq(printers.code, normaliseCode(c.req.param("code"))))
      .returning();
    if (!row) throw notFound();
    options = null;
    await syncPrinterLinks();
    announce("printers", "plates");
    return c.json(await viewOf(row));
  })

  /**
   * The printer's camera, live, as MJPEG for an <img>. It answers once the
   * first picture is in, or with an error that says what to do. With ?check
   * it answers { ok: true } instead of the pictures: the page asks that
   * first, since an <img> cannot read an error.
   */
  .get("/:code/camera", async (c) => {
    const [printer] = await db.select().from(printers).where(eq(printers.code, normaliseCode(c.req.param("code")))).limit(1);
    if (!printer) throw notFound();
    const signal = c.req.raw.signal;
    const session = await openCamera(cameraOf(printer), signal).catch((error) => {
      throw error instanceof CameraError ? new HttpError(502, error.message) : error;
    });
    if (c.req.query("check") !== undefined) {
      session.close();
      return c.json({ ok: true });
    }
    return mjpegResponse(session, signal);
  })

  /**
   * Home, pause, resume or stop, on whatever the printer is running (a print
   * from Bambu Studio included). Stopping one of our plates marks it failed.
   */
  .post("/:code/control", async (c) => {
    const { action } = await body(c, Control);
    const [printer] = await db.select().from(printers).where(eq(printers.code, normaliseCode(c.req.param("code")))).limit(1);
    if (!printer) throw notFound();
    const link = getLink(printer.id);
    const problem = controlProblem(action, { configured: Boolean(printer.host && printer.serial && printer.accessCode), live: link?.state ?? null });
    if (problem || !link) throw new HttpError(409, problem ?? "The printer is not connected right now.");
    const subtask = link.state.subtask;
    try {
      if (action === "home") await goHome(link);
      else await sendCommand(link, action);
    } catch (error) {
      throw new HttpError(502, (error as Error).message);
    }
    const plate = action === "stop" ? await markStoppedPlate(printer.id, subtask) : null;
    return c.json({ ok: true, plate });
  })

  /**
   * Jog the toolhead or the bed, extrude or retract, or set the nozzle or
   * bed temperature, while nothing is printing. Same rules as the page.
   */
  .post("/:code/toolhead", async (c) => {
    const input = await body(c, ToolheadBody);
    const [printer] = await db.select().from(printers).where(eq(printers.code, normaliseCode(c.req.param("code")))).limit(1);
    if (!printer) throw notFound();
    const link = getLink(printer.id);
    const problem = toolheadProblem(input, { configured: Boolean(printer.host && printer.serial && printer.accessCode), live: link?.state ?? null, model: printer.model });
    if (problem || !link) throw new HttpError(409, problem ?? "The printer is not connected right now.");
    try {
      await moveToolhead(link, input, printer.model);
    } catch (error) {
      throw new HttpError(502, (error as Error).message);
    }
    return c.json({ ok: true });
  })

  /** Forget the saved access code, for instance after it was reset on the printer. */
  .delete("/:code/access-code", async (c) => {
    const [row] = await db
      .update(printers)
      .set({ accessCode: null })
      .where(eq(printers.code, normaliseCode(c.req.param("code"))))
      .returning();
    if (!row) throw notFound();
    await syncPrinterLinks();
    announce("printers", "plates");
    return c.json(await viewOf(row));
  });
