import { usePrintOptions } from "@client/lib/api";
import type { PlateDetail } from "@shared/api";
import { colourOf } from "@shared/filaments";

import { modelColour } from "../plate-builder/choices";

/** Not printed yet: the spools on the printer now say what it will print with. */
const AHEAD = new Set(["draft", "slicing", "ready", "failed"]);

/**
 * The colour a plate prints in, as its print settings say: a colour picked there, else the spool on its
 * nozzle or toolhead (while it is still to print), else the colour the print asked for.
 */
export function usePlateColour(plate: PlateDetail): string;
export function usePlateColour(plate: PlateDetail | undefined): string | undefined;
export function usePlateColour(plate: PlateDetail | undefined): string | undefined {
  const options = usePrintOptions();
  if (!plate) return undefined;
  const printer = options.data?.find((p) => p.code === plate.printer.code);
  if (!printer) return plate.colourHex;
  const colourId = colourOf(plate.filament, plate.colourName)?.id ?? null;
  return modelColour(AHEAD.has(plate.status) ? printer : { ...printer, trays: [] }, plate, colourId, plate.colourHex);
}
