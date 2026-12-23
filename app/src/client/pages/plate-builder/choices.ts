import type { PlateDetail, PrintOptions, PrinterView } from "@shared/api";
import { autoArrange } from "@shared/geometry/arrange";
import { sameSize } from "@shared/nozzle-sizes";
import { bestNozzle, hasNozzleChoice, loadedSizes, nozzleChoices, sizeDiffers } from "@shared/nozzles";
import { BED_TYPES, BRIM_MODES, DEFAULT_SETTINGS, INFILL_PATTERNS, PrintSettingsSchema, SUPPORT_MODES, type PrintSettings } from "@shared/print-settings";
import { NO_COLOUR_SETTINGS, hexOfColourId, loadedSpool, profileColourFor } from "@shared/profile-colours";

/*
 * Everything one plate's panel decides, apart from what is where on the bed.
 * The filament (material and colour) is the tab's, so it is not a choice.
 */
export type Choices = {
  printerCode: string;
  processPreset: string;
  filamentPreset: string;
  /** Whose colour settings it slices with: null (or missing) follows the spool loaded on the printer, "none" uses none, else a colour id. */
  spoolColourId?: string | null;
  /** Which nozzle or toolhead, the printer's own index from 0. Null on one-nozzle printers, or not picked yet. */
  extruder: number | null;
  /** The nozzle size in mm ("0.6") when it is not the printer's own, on a printer that has several sizes. Null: the printer's own. */
  nozzle: string | null;
  bedType: string;
  settings: PrintSettings;
  notes: string;
};

export type Printer = PrintOptions[number];

/* ---------- filament profiles ---------- */

/** Whose profiles a printer's own are: "Bambu" for "@BBL H2C", "Snapmaker" for "@Snapmaker U1 (0.4 nozzle)". */
function makerOf(printer: Printer): string {
  const word = /@(\S+)/.exec(printer.defaultProcess)?.[1] ?? "";
  return word === "BBL" ? "Bambu" : word;
}

/**
 * Slicer profiles for a material, best first: the makerspace's own, then the
 * printer maker's basic one, then others made for this printer, then the
 * catch-all "@System" ones.
 */
export function profilesOf(printer: Printer, material: string) {
  const maker = makerOf(printer);
  const rank = (p: Printer["filaments"][number]) => {
    if (p.mine) return /basic/i.test(p.name) ? 0 : 1;
    const own = maker !== "" && p.name.startsWith(`${maker} `);
    const forThis = !/@System$/i.test(p.name);
    if (forThis) {
      if (own) return /\bbasic\b/i.test(p.name) ? 2 : 3;
      return /^Generic /i.test(p.name) ? 4 : 5;
    }
    if (own) return 6;
    return /^Generic /i.test(p.name) ? 7 : 8;
  };
  return printer.filaments.filter((p) => p.type === material).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** The printer cannot say what is loaded (Moonraker, PrusaLink, none): its filament profile is picked by hand, never filled in. */
export const mustPickFilament = (printer: Printer) => printer.reportsFilament === false;

/** The profile a loaded tray of this material and colour matched, when the printer reports one it offers. */
export function trayProfile(printer: Printer, material: string, colourId: string | null | undefined): string | null {
  if (mustPickFilament(printer) || !colourId) return null;
  const names = new Set(profilesOf(printer, material).map((p) => p.name));
  return (printer.trays ?? []).find((t) => t.profileName && names.has(t.profileName) && profileColourFor(colourId, t.colourId ? [t.colourId] : []))?.profileName ?? null;
}

/**
 * What colour the models on the bed are drawn in: the filament it will really print with. A colour picked
 * by hand first; then the spool on the nozzle or toolhead picked (the one matching the profile if that nozzle
 * has several); then the loaded spool the profile matched; else the colour the print asked for.
 */
export function modelColour(printer: Printer, choices: Pick<Choices, "filamentPreset" | "spoolColourId" | "extruder">, colourId: string | null, asked: string): string {
  const picked = choices.spoolColourId && choices.spoolColourId !== NO_COLOUR_SETTINGS ? hexOfColourId(choices.spoolColourId) : null;
  if (picked) return picked;
  const trays = (printer.trays ?? []).filter((t) => t.colourHex);
  if (choices.extruder !== null && trays.some((t) => t.extruder != null)) {
    const onIt = trays.filter((t) => t.extruder === choices.extruder);
    const match = choices.filamentPreset ? loadedSpool(onIt, choices.filamentPreset, colourId) : null;
    const one = match ?? (onIt.length === 1 ? onIt[0] : null);
    if (one?.colourHex) return one.colourHex;
  }
  const spool = choices.filamentPreset ? loadedSpool(trays, choices.filamentPreset, colourId) : null;
  return spool?.colourHex ?? asked;
}

/** The profile a plate starts on: none where it must be picked, else what is loaded, else the best. */
export function bestFilament(printer: Printer, material: string, colourId?: string | null): string {
  return trayProfile(printer, material, colourId) ?? profilesOf(printer, material)[0]?.name ?? "";
}

/**
 * The nozzle sizes a plate can pick on a printer: just its own (an empty list) when it has one. One that
 * reports its nozzles offers the sizes really loaded (an H2C with 0.4 mm right and 0.6 mm left: both), when
 * the slicer has a preset for them; with nothing reported, or one size on every nozzle, none.
 */
export function nozzleSizesOf(printer: Printer, view?: PrinterView): string[] {
  const offered = (printer.nozzleSizes ?? []).map((z) => z.nozzle);
  if (!printer.reportsNozzle) return offered.length >= 2 ? offered : [];
  if (!view || view.code !== printer.code || !view.live) return [];
  const loaded = loadedSizes(nozzleChoices(view, view.live)).map((size) => [printer.nozzle, ...offered].find((o) => sameSize(o, size))).filter((s): s is string => s !== undefined);
  return loaded.length >= 2 ? loaded : [];
}

/**
 * Why the picked profiles may not suit the nozzle, in words, or null. A profile's slicer base was made for one
 * size: with another nozzle the slicer may refuse it or fall back on that size's own default.
 */
export function nozzleWarning(printer: Printer, choices: Pick<Choices, "nozzle" | "processPreset" | "filamentPreset">): string | null {
  if (choices.nozzle === null) return null;
  const size = (printer.nozzleSizes ?? []).find((z) => sameSize(z.nozzle, choices.nozzle!));
  if (!size) return null;
  const bad = [size.badProcesses.includes(choices.processPreset) ? "quality" : null, size.badFilaments.includes(choices.filamentPreset) ? "filament" : null].filter(Boolean);
  if (bad.length === 0) return null;
  return `The ${bad.join(" and ")} profile${bad.length > 1 ? "s are" : " is"} for a ${printer.nozzle} mm nozzle. The slicer may not accept ${bad.length > 1 ? "them" : "it"} with ${choices.nozzle} mm.`;
}

/** A filament profile's name without the printer it is for: "Bambu PLA Basic @BBL H2C" → "Bambu PLA Basic". */
export const profileLabel = (name: string) => name.replace(/ @.*$/, "");

/* ---------- quality profiles ---------- */

/** What one process preset sets, in plain settings. Stock settings when the printer does not say. */
export function presetSettings(printer: Printer, processName: string): PrintSettings {
  const known = (printer as Partial<Pick<Printer, "processSettings">>).processSettings?.[processName];
  return known ? { ...DEFAULT_SETTINGS, ...known } : DEFAULT_SETTINGS;
}

export function sameSettings(a: PrintSettings, b: PrintSettings): boolean {
  return (Object.keys(DEFAULT_SETTINGS) as Array<keyof PrintSettings>).every((k) => a[k] === b[k]);
}

/** Custom: the settings no longer match the profile they started from. Worked out, never stored. */
export function isCustom(choices: Choices, printer: Printer): boolean {
  return !sameSettings(choices.settings, presetSettings(printer, choices.processPreset));
}

/** A profile picked: it and everything it sets. Any changes made by hand go. */
export function withProfile(choices: Choices, printer: Printer, processPreset: string): Choices {
  return { ...choices, processPreset, settings: presetSettings(printer, processPreset) };
}

/** "0.20mm High Quality @BBL P2S" or "0.16 Optimal @Snapmaker U1 (0.4 nozzle)", taken apart. */
export function parseProcess(process: string): { height: string; kind: string } | null {
  const m = /^(\d*\.?\d+)\s*(?:mm)?\s+(.+?)\s*@/.exec(process);
  if (!m) return null;
  const kind = m[2]!.replace(/ settings$/i, "").trim();
  // Prusa shouts its kinds ("STRUCTURAL"): say them like the others.
  const said = kind === kind.toUpperCase() ? kind.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : kind;
  return { height: Number(m[1]).toFixed(2), kind: said };
}

const HEIGHTS: Record<string, string> = { "0.08": "Finest", "0.12": "Very fine", "0.16": "Fine", "0.20": "Normal", "0.24": "Fast" };

/** Kinds that are just "the usual one at this height", whatever the slicer calls it. */
const PLAIN = /^(standard|optimal|fine|extra fine|draft|extra draft|speed)$/i;
/** Kinds that trade speed for a smoother finish. */
const NEAT = /^(high quality|quality)$/i;

/** A process preset in words people use. */
export function qualityOf(process: string): { label: string; hint: string } {
  const parsed = parseProcess(process);
  if (!parsed) return { label: profileLabel(process), hint: "" };
  const { height, kind } = parsed;
  const name = HEIGHTS[height] ?? `${height} mm`;
  const layers = `${height} mm layers`;
  if (NEAT.test(kind)) return { label: `${name}, neater`, hint: `${layers}, slower and smoother` };
  if (PLAIN.test(kind)) return { label: name, hint: layers };
  return { label: `${name}, ${kind}`, hint: layers };
}

/**
 * The nearest process on another printer: the same layer height first, then
 * the same kind (or the same sort of kind: plain or neater), else that
 * printer's default.
 */
/** The quality a plate starts on: the printer's default, else its first. */
export const startProcess = (printer: Printer): string => printer.defaultProcess || printer.processes[0] || "";

export function nearestProcess(process: string, printer: Printer): string {
  if (printer.processes.includes(process)) return process;
  const from = parseProcess(process);
  if (!from) return startProcess(printer);
  const sameHeight = printer.processes.filter((p) => parseProcess(p)?.height === from.height);
  if (sameHeight.length === 0) return startProcess(printer);
  const kindOf = (p: string) => parseProcess(p)!.kind;
  const group = (kind: string) => (NEAT.test(kind) ? "neat" : PLAIN.test(kind) ? "plain" : kind.toLowerCase());
  const exact = sameHeight.find((p) => kindOf(p).toLowerCase() === from.kind.toLowerCase());
  if (exact) return exact;
  const alike = sameHeight.filter((p) => group(kindOf(p)) === group(from.kind));
  const plain = sameHeight.filter((p) => PLAIN.test(kindOf(p)));
  const pick = (list: string[]) => (list.includes(printer.defaultProcess) ? printer.defaultProcess : (list.find((p) => /^standard$/i.test(kindOf(p))) ?? list[0]));
  return pick(alike) ?? pick(plain) ?? pick(sameHeight) ?? printer.defaultProcess;
}

/* ---------- starting, editing, moving ---------- */

/** What goes on a plate, for picking a printer: footprint and height of each copy. */
export type Piece = { size: { x: number; y: number; z: number } | null; copies: number };

/** Whether every copy fits on a printer's bed, and under its height. */
function fitsOn(printer: Printer, pieces: Piece[]): boolean {
  const bed = printer.bed;
  const boxes = pieces.flatMap((piece, i) => (piece.size ? Array.from({ length: piece.copies }, (_, k) => ({ id: `${i}-${k}`, size: [piece.size!.x, piece.size!.y] as [number, number] })) : []));
  return pieces.every((piece) => !piece.size || piece.size.z <= bed.height) && autoArrange(boxes, bed).overflow.length === 0;
}

/** The small printer if everything fits on it, otherwise the big one. */
function startPrinter(options: PrintOptions, pieces: Piece[]): Printer {
  const fits = (p: Printer) => fitsOn(p, pieces);
  // Ready printers first (set up, not under maintenance), then any not under maintenance, then any at all.
  const ready = options.filter((p) => p.canSend);
  const working = options.filter((p) => !p.maintenance);
  const smallFirst = [...(ready.length ? ready : working.length ? working : options)].sort((a, b) => a.bed.width - b.bed.width);
  return smallFirst.find(fits) ?? smallFirst.at(-1)!;
}

/**
 * Filled in from what is on the plate, so usually only Slice is left to press.
 * With what the person used last, that comes first: their printer if it is
 * free and everything fits, their profile, filament, sheet and settings
 * (changes by hand included), each falling back on its own when stale.
 */
export function startChoices(options: PrintOptions, material: string, pieces: Piece[], remembered: Remembered | null = null, colourId: string | null = null): Choices {
  const last = remembered ? options.find((p) => p.code === remembered.printerCode) : undefined;
  const printer = last && !last.maintenance && (last.canSend || !options.some((p) => p.canSend)) && fitsOn(last, pieces) ? last : startPrinter(options, pieces);
  const plain: Choices = {
    printerCode: printer.code,
    processPreset: startProcess(printer),
    filamentPreset: bestFilament(printer, material, colourId),
    extruder: null,
    nozzle: null,
    bedType: startBed(printer),
    settings: presetSettings(printer, startProcess(printer)),
    notes: "",
  };
  if (!remembered) return plain;

  const filamentFor = (code: string) => remembered.filaments[code]?.[material] ?? (code === remembered.printerCode && remembered.material === material ? remembered.filamentPreset : "");
  const asWas: Choices = {
    printerCode: remembered.printerCode,
    processPreset: remembered.processPreset,
    filamentPreset: filamentFor(remembered.printerCode),
    extruder: null,
    nozzle: null,
    bedType: remembered.bedType,
    settings: remembered.settings,
    notes: "",
  };
  let next: Choices;
  if (last === printer) next = asWas;
  else if (last) next = { ...onPrinter(asWas, last, printer, material, colourId), bedType: remembered.bedType };
  // Their printer is gone: their settings still come along, on the nearest profile.
  else next = { ...asWas, printerCode: printer.code, processPreset: nearestProcess(remembered.processPreset, printer), filamentPreset: "" };
  const own = filamentFor(printer.code);
  if (own) next = { ...next, filamentPreset: own };
  // What is loaded beats what was used last; a printer that cannot tell is always asked.
  const loaded = trayProfile(printer, material, colourId);
  if (loaded) next = { ...next, filamentPreset: loaded };
  if (!next.filamentPreset) next = { ...next, filamentPreset: plain.filamentPreset };
  next = { ...next, extruder: remembered.extruders[printer.code] ?? null, nozzle: remembered.nozzles?.[printer.code] || null };
  return settle(next, printer, material, colourId);
}

/* ---------- what the person used last ---------- */

/** The last print choices someone made, kept in their browser. Add fields freely; bump `v` only when one changes meaning. */
export type Remembered = {
  v: 1;
  printerCode: string;
  processPreset: string;
  filamentPreset: string;
  /** The material `filamentPreset` is for. */
  material: string;
  /** The last filament profile per printer and material: printer code → material → profile. */
  filaments: Record<string, Record<string, string>>;
  /** The last nozzle or toolhead per printer: printer code → index. */
  extruders: Record<string, number>;
  /** The last nozzle size per printer, where it has several: printer code → "0.6"; "" is the printer's own. */
  nozzles?: Record<string, string>;
  bedType: string;
  settings: PrintSettings;
};

const isText = (x: unknown): x is string => typeof x === "string";

/** Checks what came out of storage. Anything that does not look right is dropped, never trusted. */
export function readRemembered(raw: unknown): Remembered | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || !isText(r.printerCode) || !isText(r.processPreset) || !isText(r.filamentPreset) || !isText(r.bedType)) return null;
  const settings = PrintSettingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...(typeof r.settings === "object" ? r.settings : {}) });
  const filaments: Remembered["filaments"] = {};
  if (r.filaments && typeof r.filaments === "object") {
    for (const [code, byMaterial] of Object.entries(r.filaments as Record<string, unknown>)) {
      if (!byMaterial || typeof byMaterial !== "object") continue;
      const ok = Object.entries(byMaterial as Record<string, unknown>).filter((e): e is [string, string] => isText(e[1]) && e[1] !== "");
      if (ok.length) filaments[code] = Object.fromEntries(ok);
    }
  }
  const extruders: Remembered["extruders"] = {};
  if (r.extruders && typeof r.extruders === "object") {
    for (const [code, n] of Object.entries(r.extruders as Record<string, unknown>)) if (Number.isInteger(n) && (n as number) >= 0) extruders[code] = n as number;
  }
  const nozzles: Record<string, string> = {};
  if (r.nozzles && typeof r.nozzles === "object") {
    for (const [code, size] of Object.entries(r.nozzles as Record<string, unknown>)) if (isText(size) && /^(\d(\.\d{1,2})?)?$/.test(size)) nozzles[code] = size;
  }
  return {
    v: 1,
    printerCode: r.printerCode,
    processPreset: r.processPreset,
    filamentPreset: r.filamentPreset,
    material: isText(r.material) ? r.material : "",
    filaments,
    extruders,
    nozzles,
    bedType: r.bedType,
    settings: settings.success ? settings.data : DEFAULT_SETTINGS,
  };
}

/** What to remember after a change: these choices, on top of what was remembered before. */
export function remember(previous: Remembered | null, choices: Choices, material: string): Remembered {
  const filaments = { ...(previous?.filaments ?? {}) };
  if (choices.filamentPreset) filaments[choices.printerCode] = { ...filaments[choices.printerCode], [material]: choices.filamentPreset };
  const extruders = { ...(previous?.extruders ?? {}) };
  if (choices.extruder != null) extruders[choices.printerCode] = choices.extruder;
  const nozzles = { ...(previous?.nozzles ?? {}), [choices.printerCode]: choices.nozzle ?? "" };
  return {
    ...previous,
    v: 1,
    printerCode: choices.printerCode,
    processPreset: choices.processPreset,
    filamentPreset: choices.filamentPreset,
    material,
    filaments,
    extruders,
    nozzles,
    bedType: choices.bedType,
    settings: choices.settings,
  };
}

const storageKey = (userId: string) => `pp:last-print:${userId}`;

export function loadRemembered(userId: string | undefined): Remembered | null {
  if (!userId) return null;
  try {
    const raw = globalThis.localStorage?.getItem(storageKey(userId));
    return raw ? readRemembered(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveRemembered(userId: string | undefined, choices: Choices, material: string): void {
  if (!userId) return;
  try {
    globalThis.localStorage?.setItem(storageKey(userId), JSON.stringify(remember(loadRemembered(userId), choices, material)));
  } catch {
    // Storage full or blocked: the next plate just starts plain.
  }
}

/** The choices a plate was made with, for editing it. Its own settings stay, so it may show as Custom. */
export function choicesOf(plate: PlateDetail): Choices {
  return {
    printerCode: plate.printer.code,
    processPreset: plate.processPreset,
    filamentPreset: plate.filamentPreset,
    spoolColourId: plate.spoolColourId ?? null,
    extruder: plate.extruder ?? null,
    nozzle: plate.nozzle ?? null,
    bedType: plate.bedType,
    settings: { ...DEFAULT_SETTINGS, ...plate.settings },
    notes: plate.notes,
  };
}

/**
 * The filament profile to use on `to`: none where it must be picked by hand;
 * what is loaded there; the same one if it has it and it was picked on purpose; else its best.
 */
function nearestFilament(current: string, from: Printer, to: Printer, material: string, colourId: string | null): string {
  const loaded = trayProfile(to, material, colourId);
  if (loaded) return loaded;
  const best = profilesOf(to, material)[0]?.name ?? "";
  const picked = current !== "" && current !== bestFilament(from, material, colourId);
  if (!picked) return best;
  const same = profilesOf(to, material).find((p) => p.name === current) ?? profilesOf(to, material).find((p) => profileLabel(p.name) === profileLabel(current));
  return same?.name ?? best;
}

/**
 * The same choices on another printer, as near as its profiles allow. Changes
 * made by hand come along; untouched settings become the new profile's own.
 */
export function onPrinter(choices: Choices, from: Printer, to: Printer, material: string, colourId: string | null = null): Choices {
  const processPreset = nearestProcess(choices.processPreset, to);
  return {
    ...choices,
    printerCode: to.code,
    processPreset,
    filamentPreset: nearestFilament(choices.filamentPreset, from, to, material, colourId),
    // Another printer's spools: follow what is loaded on this one.
    spoolColourId: null,
    // Another printer's nozzles are not these: its own default is picked once it is known.
    extruder: null,
    nozzle: null,
    bedType: startBed(to),
    settings: isCustom(choices, from) ? choices.settings : presetSettings(to, processPreset),
  };
}

const isBedSheet = (bed: string) => (BED_TYPES as readonly string[]).includes(bed);

/** The sheet a plate starts on: the printer's own if it names one we know, else Textured PEI. */
export const startBed = (printer: Printer): string => (isBedSheet(printer.bedType) ? printer.bedType : "Textured PEI Plate");

/**
 * Choices with nothing the printer cannot show: a value a select does not
 * offer becomes the nearest one it does. Returns the same object when all is well.
 */
export function settle(choices: Choices, printer: Printer, material: string, colourId: string | null = null): Choices {
  const next = { ...choices };
  if (!printer.processes.includes(next.processPreset)) next.processPreset = nearestProcess(next.processPreset, printer);
  const profiles = profilesOf(printer, material);
  if (profiles.length > 0 && !profiles.some((p) => p.name === next.filamentPreset)) {
    const alike = next.filamentPreset ? profiles.find((p) => profileLabel(p.name) === profileLabel(next.filamentPreset))?.name : undefined;
    // Where it must be picked, only the same profile under another name stands in; otherwise it waits to be picked.
    next.filamentPreset = alike ?? trayProfile(printer, material, colourId) ?? profiles[0]!.name;
  }
  if (!isBedSheet(next.bedType)) next.bedType = startBed(printer);
  // A nozzle size the printer does not have (or one that is its own) is the printer's own.
  if (next.nozzle !== null && !(printer.nozzleSizes ?? []).some((z) => sameSize(z.nozzle, next.nozzle!) && !sameSize(z.nozzle, printer.nozzle))) next.nozzle = null;
  const s = choices.settings;
  const fix: Partial<PrintSettings> = {};
  if (!INFILL_PATTERNS.some((o) => o.value === s.infillPattern)) fix.infillPattern = DEFAULT_SETTINGS.infillPattern;
  if (!SUPPORT_MODES.some((o) => o.value === s.support)) fix.support = DEFAULT_SETTINGS.support;
  if (!BRIM_MODES.some((o) => o.value === s.brim)) fix.brim = DEFAULT_SETTINGS.brim;
  if (Object.keys(fix).length) next.settings = { ...s, ...fix };
  const same = next.processPreset === choices.processPreset && next.filamentPreset === choices.filamentPreset && next.bedType === choices.bedType && next.nozzle === choices.nozzle && next.settings === choices.settings;
  return same ? choices : next;
}

/**
 * The nozzle or toolhead, settled against what the printer reports: none on a
 * one-nozzle printer; one that exists on the others, of the plate's size and
 * able to reach every part of it (`reach`, from plateReach: null when any
 * can). `pick` fills an empty choice with the best for the tab's filament
 * (what is loaded where), else the one in use; off, an empty choice stays
 * empty (an old plate left it to the slicer) unless only some nozzles reach.
 * When no nozzle of the plate's size can reach, the size follows the nozzle
 * that can (the left one on an H2C, for a part in its own strip).
 */
export function settleNozzle(choices: Choices, view: PrinterView | undefined, material: string, colourHex: string, pick: boolean, reach: readonly number[] | null = null, printer?: Printer): Choices {
  if (!view || view.code !== choices.printerCode) return choices;
  if (!hasNozzleChoice(view, view.live)) return choices.extruder === null ? choices : { ...choices, extruder: null };
  const heads = nozzleChoices(view, view.live);
  let next = choices;
  // A size no nozzle has on any more goes back to the printer's own (sizes known only when it reports them).
  const sizes = printer ? nozzleSizesOf(printer, view) : [];
  if (printer?.reportsNozzle && next.nozzle !== null && loadedSizes(heads).length > 0 && !sizes.some((z) => sameSize(z, next.nozzle!))) next = { ...next, nozzle: null };
  const reaches = (h: (typeof heads)[number]) => reach == null || reach.includes(h.index);
  let size = next.nozzle ?? view.nozzle;
  const fits = (h: (typeof heads)[number]) => !sizeDiffers(h.diameter, size) && reaches(h);
  if (!heads.some(fits)) {
    // Out of reach for every nozzle of this size: take the size of one that reaches, when it can be sliced for.
    const other = heads.find((h) => reaches(h) && h.diameter != null && sizes.some((z) => sameSize(z, h.diameter!)));
    if (other) {
      const found = sizes.find((z) => sameSize(z, other.diameter!))!;
      size = found;
      next = { ...next, nozzle: printer && sameSize(found, printer.nozzle) ? null : found };
    }
  }
  if (next.extruder !== null && heads.some((h) => h.index === next.extruder && fits(h))) return next;
  if (next.extruder === null && !pick && reach == null) return next;
  if (!heads.some(fits)) return next.extruder !== null && heads.some((h) => h.index === next.extruder) ? next : { ...next, extruder: bestNozzle(heads, material, colourHex, size) };
  return { ...next, extruder: bestNozzle(heads, material, colourHex, size, reach) };
}
