/**
 * Printer names: several of one model are allowed, so a name already taken
 * by a printer in use gets " (2)", " (3)"… Like plate names (plate-name.ts),
 * but the first printer keeps the plain name and the next is number 2.
 * Pure: the server passes in the names of the printers not taken away.
 */

export const PRINTER_NAME_MAX = 60;

/** What someone typed, tidied: spaces squeezed, cut to length. */
export const tidyPrinterName = (name: string): string => name.replace(/\s+/g, " ").trim().slice(0, PRINTER_NAME_MAX).trim();

/** "Voron 2.4 (3)" → "Voron 2.4". */
const stemOf = (name: string): string => name.replace(/ \(\d{1,3}\)$/, "") || name;

/** A name none of `taken` has: the one asked for if free, else "<name> (2)", "(3)"… Case does not count. */
export function uniquePrinterName(wanted: string, taken: Iterable<string>): string {
  const used = new Set<string>();
  for (const name of taken) used.add(name.toLowerCase());
  if (!used.has(wanted.toLowerCase())) return wanted;
  const stem = stemOf(wanted);
  for (let k = 2; ; k += 1) {
    const next = `${stem} (${k})`;
    if (!used.has(next.toLowerCase())) return next;
  }
}
