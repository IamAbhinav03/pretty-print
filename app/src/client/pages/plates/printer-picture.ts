import { request, savePrinterPicture } from "@client/lib/api";
import type { PlateDetail, PlateView } from "@shared/api";

/*
 * The pictures a printer shows on its screen for a plate are drawn in the
 * browser and kept on the server. The plate builder draws them on every
 * save; plates made before it did have none, so they are drawn here, the
 * first time such a plate is about to go to a printer (or is opened).
 */

type Plate = Pick<PlateView, "code" | "revision" | "hasPrinterPicture" | "objectCount" | "demo"> & Partial<Pick<PlateDetail, "parts" | "colourHex">>;

/** How long a send waits for the drawing before it goes without one. */
export const PICTURE_WAIT_MS = 8000;

/** Kept this visit, per plate and revision: drawn once, whatever the cached plate still says. */
const kept = new Set<string>();
const drawing = new Map<string, Promise<void>>();

const keyOf = (plate: Pick<PlateView, "code" | "revision">) => `${plate.code}:${plate.revision}`;

/** True when a plate still needs its printer pictures drawn: it has objects, is real, and has none kept. */
export const needsPrinterPicture = (plate: Pick<PlateView, "hasPrinterPicture" | "objectCount" | "demo">, keptAlready = false) =>
  !plate.hasPrinterPicture && !plate.demo && plate.objectCount > 0 && !keptAlready;

/** Resolves when `run` does, or after `ms`, whichever is first. Never rejects. */
export function settleWithin(run: Promise<unknown>, ms: number): Promise<"done" | "late"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((resolve) => {
    timer = setTimeout(() => resolve("late"), ms);
  });
  return Promise.race([run.then(() => "done" as const, () => "done" as const), late]).finally(() => clearTimeout(timer));
}

/**
 * Draw the plate's printer pictures from its models and keep them, if they
 * are missing (once per revision per visit; a second ask joins the first).
 * Never rejects: a print without a picture still prints.
 */
export function keepPrinterPicture(plate: Plate): Promise<void> {
  const key = keyOf(plate);
  if (!needsPrinterPicture(plate, kept.has(key))) return Promise.resolve();
  let run = drawing.get(key);
  if (!run) {
    run = (async () => {
      const detail = plate.parts && plate.colourHex ? { parts: plate.parts, colourHex: plate.colourHex, hasPrinterPicture: false } : await request<PlateDetail>(`/plates/${encodeURIComponent(plate.code)}`);
      if (!detail.hasPrinterPicture) {
        const { drawPrinterPictureOf } = await import("./draw-plate");
        await savePrinterPicture(plate.code, await drawPrinterPictureOf(detail));
      }
      kept.add(key);
    })()
      .catch((error: unknown) => console.warn(`Could not draw the printer's picture of ${plate.code}:`, error))
      .finally(() => drawing.delete(key));
    drawing.set(key, run);
  }
  return run;
}

/**
 * Just before a plate goes to its printer: make sure its printer pictures
 * are kept, waiting at most `waitMs`. A drawing still going carries on and
 * is kept for the next print. Never throws.
 */
export async function ensurePrinterPicture(plate: Plate, waitMs = PICTURE_WAIT_MS): Promise<void> {
  if ((await settleWithin(keepPrinterPicture(plate), waitMs)) === "late") console.warn(`The printer's picture of ${plate.code} is taking a while; it goes without one.`);
}
