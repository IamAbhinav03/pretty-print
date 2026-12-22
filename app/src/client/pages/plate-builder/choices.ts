import type { PlateDetail, PrintOptions } from "@shared/api";
import { autoArrange } from "@shared/geometry/arrange";
import { PRINTER_BEDS } from "@shared/geometry/printers";
import { DEFAULT_SETTINGS, type PrintSettings } from "@shared/print-settings";

/*
 * Everything one plate's panel decides, apart from what is where on the bed.
 * The filament (material and colour) is the tab's, so it is not a choice.
 */
export type Choices = {
  printerCode: string;
  processPreset: string;
  filamentPreset: string;
  bedType: string;
  settings: PrintSettings;
  notes: string;
};

export type Printer = PrintOptions[number];

/** Slicer profiles for a material: the makerspace's own first, then Bambu's, then the generic ones. */
export function profilesOf(printer: Printer, material: string) {
  const rank = (p: Printer["filaments"][number]) => (p.mine ? (/basic/i.test(p.name) ? 0 : 1) : /^Bambu .*Basic/i.test(p.name) ? 2 : /^Bambu/i.test(p.name) ? 3 : 4);
  return printer.filaments.filter((p) => p.type === material).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** What goes on a plate, for picking a printer: footprint and height of each copy. */
export type Piece = { size: { x: number; y: number; z: number } | null; copies: number };

/** The small printer if everything fits on it, otherwise the big one. */
function startPrinter(options: PrintOptions, pieces: Piece[]): Printer {
  const fits = (p: Printer) => {
    const bed = PRINTER_BEDS[p.bed];
    const boxes = pieces.flatMap((piece, i) => (piece.size ? Array.from({ length: piece.copies }, (_, k) => ({ id: `${i}-${k}`, size: [piece.size!.x, piece.size!.y] as [number, number] })) : []));
    return pieces.every((piece) => !piece.size || piece.size.z <= bed.height) && autoArrange(boxes, bed).overflow.length === 0;
  };
  const smallFirst = [...options].sort((a, b) => PRINTER_BEDS[a.bed].width - PRINTER_BEDS[b.bed].width);
  return smallFirst.find(fits) ?? smallFirst.at(-1)!;
}

/** Filled in from what is on the plate, so usually only Slice is left to press. */
export function startChoices(options: PrintOptions, material: string, pieces: Piece[]): Choices {
  const printer = startPrinter(options, pieces);
  return {
    printerCode: printer.code,
    processPreset: printer.defaultProcess,
    filamentPreset: profilesOf(printer, material)[0]?.name ?? "",
    bedType: printer.bedType,
    settings: DEFAULT_SETTINGS,
    notes: "",
  };
}

/** The choices a plate was made with, for editing it. */
export function choicesOf(plate: PlateDetail): Choices {
  return {
    printerCode: plate.printer.code,
    processPreset: plate.processPreset,
    filamentPreset: plate.filamentPreset,
    bedType: plate.bedType,
    settings: { ...DEFAULT_SETTINGS, ...plate.settings },
    notes: plate.notes,
  };
}

/** The same choices on another printer, as near as its profiles allow. */
export function onPrinter(choices: Choices, printer: Printer, material: string): Choices {
  const same = qualityOf(choices.processPreset).label;
  return {
    ...choices,
    printerCode: printer.code,
    processPreset: printer.processes.find((p) => qualityOf(p).label === same) ?? printer.defaultProcess,
    filamentPreset: profilesOf(printer, material)[0]?.name ?? "",
    bedType: printer.bedType,
  };
}

const HEIGHTS: Record<string, string> = { "0.08": "Finest", "0.12": "Very fine", "0.16": "Fine", "0.20": "Normal", "0.24": "Fast" };

/** "0.20mm High Quality @BBL P2S" in words people use. */
export function qualityOf(process: string): { label: string; hint: string } {
  const [, height = "", kind = process] = /^([\d.]+)mm (.+?) @/.exec(process) ?? [];
  const name = HEIGHTS[height] ?? height;
  const layers = height ? `${height} mm layers` : "";
  if (/high quality/i.test(kind)) return { label: `${name}, neater`, hint: `${layers}, slower and smoother` };
  if (/standard/i.test(kind)) return { label: name, hint: layers };
  return { label: kind.replace(/ settings$/i, ""), hint: layers };
}
