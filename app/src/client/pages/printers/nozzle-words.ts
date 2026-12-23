import type { PrinterView } from "@shared/api";
import { mm, nozzleChoices, sizeDiffers } from "@shared/nozzles";
import type { PrinterState } from "@shared/printer-state";
export { readingsOf, type Reading } from "@shared/printer-temps";

/**
 * When the nozzle the printer reports is not the size it is set up (and
 * slices) for: the size it has, and the words. Names the nozzle when only
 * some differ. Null when they agree, or nothing was reported.
 */
export function nozzleMismatch(printer: Pick<PrinterView, "look" | "link" | "nozzle">, live: PrinterState | null | undefined): { diameter: number; message: string } | null {
  const choices = nozzleChoices(printer, live);
  const off = choices.filter((c) => sizeDiffers(c.diameter, printer.nozzle));
  if (off.length === 0) return null;
  const diameter = off[0]!.diameter!;
  const set = `set up for ${mm(printer.nozzle)}`;
  const reported = choices.filter((c) => c.diameter != null);
  if (off.length === reported.length && off.every((c) => c.diameter === diameter)) {
    const what = choices.length >= 2 ? (printer.link === "bambu" ? "Both nozzles are" : "Every toolhead is") : `The printer has a ${mm(diameter)} nozzle on`;
    return { diameter, message: choices.length >= 2 ? `${what} ${mm(diameter)}, but the printer is ${set}.` : `${what}, but it is ${set}.` };
  }
  const names = off.map((c) => (printer.link === "bambu" ? `the ${c.label.toLowerCase()}` : c.label));
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  const sizes = [...new Set(off.map((c) => c.diameter))];
  const has = sizes.length === 1 ? `${off.length === 1 ? "is" : "are"} ${mm(diameter)}` : `${off.length === 1 ? "is" : "are"} ${sizes.map((d) => mm(d!)).join(" and ")}`;
  const sentence = `${list} ${has}, but the printer is ${set}.`;
  return { diameter, message: sentence.charAt(0).toUpperCase() + sentence.slice(1) };
}
