import type { PrinterState } from "./printer-state";

/*
 * Nozzle sizes a printer can be sliced for. A printer that reports its own
 * nozzle (a Bambu, a U1's toolheads) is simply set to what it says. One that
 * cannot (PrusaLink, plain Klipper, none) keeps a list of sizes the makerspace
 * has for it, 0.4 mm by default, and a plate picks one of them.
 */

/** Does the printer say what nozzle is on? Saved once; before that Bambus are taken to, others not. */
export function reportsNozzleOf(printer: { link: string; reportsNozzle: boolean | null }): boolean {
  return printer.reportsNozzle ?? printer.link === "bambu";
}

/** What one full report says, or null when it is too early to tell. A toolchanger says it when its toolheads carry a nozzle size. */
export function senseNozzle(link: string, state: PrinterState): boolean | null {
  if (link === "bambu") return true;
  if (state.connection !== "online" || state.lastReportAt === null) return null;
  return (state.toolheads ?? []).some((h) => typeof h.nozzle === "number");
}

/** "0.40" and "0.4" are the same size. */
export const sameSize = (a: string | number, b: string | number) => Number(a) === Number(b);

/**
 * The sizes to save for a printer: what the admin ticked, in order of size,
 * without repeats. Throws the sentence to show when none is ticked or the
 * model has no profile for one of them.
 */
export function cleanNozzles(wanted: readonly string[], offered: readonly string[]): string[] {
  const sizes: string[] = [];
  for (const raw of wanted) {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) throw new Error(`"${raw}" is not a nozzle size.`);
    const found = offered.find((o) => sameSize(o, n));
    if (!found) throw new Error(`There is no profile for a ${n} mm nozzle on this printer.`);
    if (!sizes.some((s) => sameSize(s, found))) sizes.push(found);
  }
  if (sizes.length === 0) throw new Error("Keep at least one nozzle size.");
  return sizes.sort((a, b) => Number(a) - Number(b));
}

/** The sizes a printer is sliced for, always including the one it is set to. */
export function sizesOf(printer: { nozzle: string; nozzles?: readonly string[] | null }): string[] {
  const list = [...(printer.nozzles ?? [])];
  if (!list.some((s) => sameSize(s, printer.nozzle))) list.push(printer.nozzle);
  return list.sort((a, b) => Number(a) - Number(b));
}

type Sized = { nozzle: string; machine: string; defaultProcess: string };

/**
 * What to slice a plate with: its own nozzle's machine preset (and that
 * size's default process, for a retry) when it differs from the printer's,
 * else the printer's own. Null when the model has no preset for that size.
 */
export function machineFor(
  printer: { nozzle: string; machinePreset: string; defaultProcess: string },
  plateNozzle: string | null | undefined,
  catalogue: readonly Sized[],
): { machine: string; defaultProcess: string; other: boolean } | null {
  if (plateNozzle == null || sameSize(plateNozzle, printer.nozzle)) return { machine: printer.machinePreset, defaultProcess: printer.defaultProcess, other: false };
  const found = catalogue.find((c) => sameSize(c.nozzle, plateNozzle));
  return found ? { machine: found.machine, defaultProcess: found.defaultProcess, other: true } : null;
}

/** The own profiles whose base is not among what another machine preset accepts. */
export function misfits(own: ReadonlyArray<{ name: string; base: string }>, accepted: Iterable<string>): string[] {
  const ok = new Set(accepted);
  return own.filter((p) => !ok.has(p.base)).map((p) => p.name);
}

/** Every nozzle's size, by index, when each one reported a size and they are not all the same; else undefined. */
export function reportedSizes(readings: ReadonlyArray<{ id: number; diameter?: number | null }> | undefined): string[] | undefined {
  if (!readings || readings.length < 2) return undefined;
  const sorted = [...readings].sort((a, b) => a.id - b.id);
  if (sorted.some((r, i) => r.id !== i || r.diameter == null || !(r.diameter > 0))) return undefined;
  const sizes = sorted.map((r) => String(r.diameter));
  return new Set(sizes).size > 1 ? sizes : undefined;
}
