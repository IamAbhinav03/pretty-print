import type { JobView, PrintOptions } from "@shared/api";
import { FILAMENTS, colourOf, filamentById } from "@shared/filaments";
import { autoArrange } from "@shared/geometry/arrange";
import { PRINTER_BEDS } from "@shared/geometry/printers";
import { DEFAULT_SETTINGS, type PrintSettings } from "@shared/print-settings";

/** Everything the panel decides, apart from what is where on the bed. */
export type Choices = {
  printerId: number;
  filament: string;
  colourName: string | null;
  processPreset: string;
  filamentPreset: string;
  bedType: string;
  settings: PrintSettings;
  notes: string;
};

export type Printer = PrintOptions[number];

/** The most common answer; the earliest of them when it is a tie. */
function majority<T>(list: T[]): T | undefined {
  const count = new Map<T, number>();
  for (const x of list) count.set(x, (count.get(x) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export const filamentsOf = (printer: Printer) => FILAMENTS.filter((f) => printer.filaments.some((p) => p.type === f.id));

/** Slicer profiles for a filament: the makerspace's own first, then Bambu's, then the generic ones. */
export function profilesOf(printer: Printer, filament: string) {
  const rank = (p: Printer["filaments"][number]) => (p.mine ? (/basic/i.test(p.name) ? 0 : 1) : /^Bambu .*Basic/i.test(p.name) ? 2 : /^Bambu/i.test(p.name) ? 3 : 4);
  return printer.filaments.filter((p) => p.type === filament).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** How many copies to start with: what is still to do, or all of them again. */
export const copiesToDo = (job: JobView) => Math.min(50, job.quantity > job.plated ? job.quantity - job.plated : job.quantity);

/** The small printer if everything fits on it, otherwise the big one. */
function startPrinter(options: PrintOptions, jobs: JobView[]): Printer {
  const fits = (p: Printer) => {
    const bed = PRINTER_BEDS[p.bed];
    const pieces = jobs.flatMap((j) => (j.size ? Array.from({ length: copiesToDo(j) }, (_, k) => ({ id: `${j.id}-${k}`, size: [j.size!.x, j.size!.y] as [number, number] })) : []));
    return jobs.every((j) => !j.size || j.size.z <= bed.height) && autoArrange(pieces, bed).overflow.length === 0;
  };
  const smallFirst = [...options].sort((a, b) => PRINTER_BEDS[a.bed].width - PRINTER_BEDS[b.bed].width);
  return smallFirst.find(fits) ?? smallFirst.at(-1)!;
}

/** Fill in everything from what people asked for, so usually only Slice it is left. */
export function startChoices(options: PrintOptions, jobs: JobView[]): Choices {
  const printer = startPrinter(options, jobs);
  const asked = majority(jobs.map((j) => filamentById(j.filament)?.id).filter((f) => f !== undefined));
  const usable = filamentsOf(printer);
  const filament = usable.find((f) => f.id === asked)?.id ?? usable[0]?.id ?? "PLA";
  const colour = majority(jobs.map((j) => colourOf(filament, j.colourName)?.name).filter((c) => c !== undefined));
  return {
    printerId: printer.id,
    filament,
    colourName: colour ?? null,
    processPreset: printer.defaultProcess,
    filamentPreset: profilesOf(printer, filament)[0]?.name ?? "",
    bedType: printer.bedType,
    settings: DEFAULT_SETTINGS,
    notes: "",
  };
}

/** The same choices on another printer, as near as its profiles allow. */
export function onPrinter(choices: Choices, printer: Printer): Choices {
  const same = qualityOf(choices.processPreset).label;
  const usable = filamentsOf(printer);
  const filament = usable.some((f) => f.id === choices.filament) ? choices.filament : (usable[0]?.id ?? choices.filament);
  return {
    ...choices,
    printerId: printer.id,
    filament,
    colourName: colourOf(filament, choices.colourName)?.name ?? null,
    processPreset: printer.processes.find((p) => qualityOf(p).label === same) ?? printer.defaultProcess,
    filamentPreset: profilesOf(printer, filament)[0]?.name ?? "",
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

/** Which jobs asked for something else than this plate prints in, in one sentence. */
export function mismatch(jobs: JobView[], choices: Choices): string | null {
  const odd = jobs.filter((j) => (j.filament && filamentById(j.filament)?.id !== choices.filament) || (j.colourName && choices.colourName && j.colourName !== choices.colourName));
  if (odd.length === 0) return null;
  const wants = (j: JobView) => `${j.title} asked for ${[j.colourName?.toLowerCase(), filamentById(j.filament)?.id].filter(Boolean).join(" ")}`;
  return `${odd.slice(0, 2).map(wants).join(", ")}${odd.length > 2 ? ` and ${odd.length - 2} more want something else` : ""}.`;
}
