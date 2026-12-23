import type { PrinterView, SendInput } from "@shared/api";
import { mm, nozzleBlock, nozzleChoices, plateSize, type FilamentSource, type NozzleChoice } from "@shared/nozzles";
import type { AmsTray, PrinterState } from "@shared/printer-state";
import { colourDistance, family, sameFamily, trayWarning } from "@shared/tray-match";

/*
 * What the send dialog lists: a printer's loaded filaments, grouped by the
 * nozzle or toolhead they feed, each either usable for this plate or not,
 * with the reason in words. Pure, so it can be tested without a printer.
 */

type Printer = Pick<PrinterView, "look" | "link" | "name" | "nozzle">;

export type SendRow = {
  source: FilamentSource;
  /** The nozzle or toolhead it feeds (the printer's own index). */
  nozzle: number;
  /** Why it cannot be used for this plate; null when it can. */
  reason: string | null;
  /** A quiet word on a usable row: it will be sliced again, or the printer does not say what is loaded. */
  note: string | null;
  /** Picking it means slicing the plate again for its nozzle first. */
  reslice: boolean;
  /** The printer does not say what filament it holds (but does not say it is empty either). */
  unknown: boolean;
};

export type SendGroup = {
  choice: NozzleChoice;
  /** "Left nozzle · 0.4 mm"; null on a one-nozzle printer. */
  header: string | null;
  /** Why this nozzle or toolhead cannot print the plate (another size, or out of reach); null when it can. */
  blocked: string | null;
  rows: SendRow[];
};

/** What the send dialog knows about the plate. */
export type SendPlate = {
  filament: string;
  /** The plate's own (null: none chosen; undefined: not saved yet). */
  extruder: number | null | undefined;
  /** The size it is for, when not the printer's own. */
  nozzle?: string | null;
  /** The nozzles that reach every part of it (null or missing: any). */
  reach?: readonly number[] | null;
};

/**
 * The nozzle a plate was sliced for on this printer: its own choice; on a
 * toolchanger the first toolhead when it has none (that is the one it
 * prints with). Null when not known: an H2 plate left to the slicer, or a
 * plate not saved yet (`undefined`).
 */
export function slicedNozzle(printer: Pick<PrinterView, "link">, extruder: number | null | undefined, count: number): number | null {
  if (extruder === undefined || count < 2) return null;
  if (printer.link === "bambu") return extruder;
  return extruder ?? 0;
}

/** "Left nozzle · 0.4 mm", "T3 · 0.4 mm", "Right nozzle". */
export const groupHeader = (choice: Pick<NozzleChoice, "label" | "diameter">) => (choice.diameter != null ? `${choice.label} · ${mm(choice.diameter)}` : choice.label);

/** "the left nozzle", "T3". */
export const nozzleName = (choice: Pick<NozzleChoice, "label">) => (/^T\d+$/.test(choice.label) ? choice.label : `the ${choice.label.toLowerCase()}`);

/** The words for a material: "PLA" for any PLA, as the family goes. */
const familyWords = (type: string) => family(type) ?? type;

/**
 * Every filament the printer reports, by nozzle or toolhead, and whether
 * this plate can print with it:
 *   - empty slots, other materials and nozzles of another size cannot;
 *   - one the printer says nothing about can, with a note;
 *   - one on another nozzle can: the plate is sliced again for it first.
 * A printer that knows nothing of its filament gives no groups.
 *   extruder  the plate's own (null: none chosen; undefined: not saved yet).
 */
export function sendGroups(printer: Printer, live: PrinterState | null | undefined, plate: SendPlate): SendGroup[] {
  const choices = nozzleChoices(printer, live);
  const many = choices.length >= 2;
  const known = plate.extruder !== undefined;
  const target = slicedNozzle(printer, plate.extruder, choices.length);
  const needs = { size: plateSize(printer, plate), reach: many ? plate.reach : null };
  return choices
    .filter((c) => c.sources.length > 0)
    .map((choice) => ({
      choice,
      header: many ? groupHeader(choice) : null,
      blocked: nozzleBlock(choice, choices, needs),
      rows: choice.sources.map((source): SendRow => {
        const head = live?.toolheads?.find((h) => h.index === choice.index);
        // A toolhead that has not said it is empty, with no type, may hold anything.
        const unknown = !source.type && source.tray == null && head?.loaded !== false;
        const row = { source, nozzle: choice.index, note: null, reslice: false, unknown };
        if (!source.loaded && !unknown) return { ...row, reason: printer.link === "bambu" ? "Empty." : "No filament loaded." };
        if (source.type && !sameFamily(source.type, plate.filament)) return { ...row, reason: `Holds ${familyWords(source.type)}. This plate is ${familyWords(plate.filament)}.` };
        const blocked = nozzleBlock(choice, choices, needs);
        if (blocked) return { ...row, reason: blocked };
        // An H2 plate left to the slicer is sliced again for the nozzle its spool feeds, to be sure.
        const reslice = many && known && (target == null || choice.index !== target);
        const note = reslice ? `It will be sliced again for ${nozzleName(choice)} first.` : unknown ? "The printer doesn't say what's loaded here." : null;
        return { ...row, reason: null, note, reslice };
      }),
    }));
}

/**
 * The usable row to start on: nearest colour, a little in favour of the
 * nozzle the plate was sliced for (slicing again takes time); ones the
 * printer says nothing about last.
 */
export function bestRow(groups: SendGroup[], colourHex: string): SendRow | null {
  let best: { row: SendRow; d: number } | null = null;
  for (const row of groups.flatMap((g) => g.rows)) {
    if (row.reason) continue;
    const d = (row.source.colour && row.source.type ? colourDistance(row.source.colour, colourHex) : 900) + (row.reslice ? 60 : 0);
    if (!best || d < best.d) best = { row, d };
  }
  return best?.row ?? null;
}

/** The heads-up for a picked row whose colour is not the plate's. */
export function rowWarning(row: SendRow | null, material: string, colourHex: string): string | null {
  if (!row || !row.source.type) return null;
  const words = trayWarning(row.source as Pick<AmsTray, "type" | "colour"> as AmsTray, material, colourHex);
  return row.source.tray == null ? (words?.replace(/^That tray/, "That toolhead").replace(/tray's/, "toolhead's") ?? null) : words;
}

/** The words of one row: "PLA Basic · AMS 1 · slot 3 · 80% left". */
export function rowWords(source: FilamentSource, unknown = false): { title: string; detail: string } {
  // Bambu names carry the type already ("PLA Basic"); a U1's do not ("Generic").
  const named = source.name && source.type && source.name.toUpperCase().includes(source.type.toUpperCase());
  const title = unknown
    ? "Filament not reported"
    : !source.loaded
      ? source.tray == null
        ? "No filament"
        : "Empty slot"
      : named
        ? source.name!
        : [source.type, source.name].filter(Boolean).join(" ");
  const detail = [source.place, source.remain != null && source.loaded ? `${source.remain}% left` : null].filter(Boolean).join(" · ");
  return { title, detail };
}

/**
 * The send options for a row: a Bambu tray goes as ams_mapping (a toolhead
 * is no tray), and the nozzle: the plate's own when the row is on it, else
 * the row's (it is sliced again for it). One-nozzle printers say none.
 */
export function sendOptionsFor(row: SendRow | null, checks: Omit<SendInput, "amsTray" | "extruder">, plateExtruder: number | null | undefined, many: boolean): SendInput {
  const options: SendInput = { amsTray: row?.source.tray ?? null, ...checks };
  if (!many || !row) return plateExtruder === undefined ? options : { ...options, extruder: plateExtruder };
  return { ...options, extruder: !row.reslice && plateExtruder !== undefined ? plateExtruder : row.nozzle };
}

/** "Part of the plate is where only the left nozzle reaches, so it prints with the left nozzle." */
export function zoneWords(reach: readonly number[], choices: readonly Pick<NozzleChoice, "index" | "label">[]): string | null {
  const can = choices.filter((c) => reach.includes(c.index));
  if (can.length === choices.length) return null;
  if (can.length === 0) return "No one nozzle reaches every part of this plate. Move the parts toward the middle, then slice it again.";
  const names = can.map((c) => (/^T\d+$/.test(c.label) ? c.label : `the ${c.label.toLowerCase()}`)).join(" or ");
  return `Part of the plate is where only ${names} reaches, so it prints with ${can.length === 1 ? names : "one of those"}.`;
}
