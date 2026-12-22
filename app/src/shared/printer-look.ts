/**
 * How a printer is drawn: one base drawing plus a few parts, mixed per model,
 * in the accent colour the admin gave that printer.
 *
 * Pure data: safe to import on the server.
 */

/** The base drawings, one per family of machine. */
export const ART_BASES = ["voron2", "voron0", "ender", "prusa", "snapmaker", "bambu-h2", "bambu-p2"] as const;
export type ArtBase = (typeof ART_BASES)[number];

export const ART_BASE_NAMES: Record<ArtBase, string> = {
  voron2: "Voron 2",
  voron0: "Voron 0",
  ender: "Open bed-slinger",
  prusa: "Prusa Core One",
  snapmaker: "Snapmaker U1",
  "bambu-h2": "Bambu H2",
  "bambu-p2": "Bambu P2",
};

/** The parts that hang on a base. */
export type PrinterLook = {
  base: ArtBase;
  /** Nozzles on the head: a dual extruder draws two. */
  extruders: 1 | 2;
  /** An AMS box on top. */
  ams: boolean;
  /** Spools on the sides: none, one hanging on one side, or four (two each side). */
  spools: 0 | 1 | 4;
};

/** Accent colours, in the order new printers get them. Names of marker colours, so they follow the theme. */
export const ACCENTS = ["orange", "yellow", "pink", "mint", "sky", "violet", "blue"] as const;
/** One of the marker colours by name. */
export type AccentName = (typeof ACCENTS)[number];
/** A printer's accent: a marker colour by name, or any colour as "#rrggbb". */
export type Accent = AccentName | `#${string}`;

const HEX = /^#[0-9a-f]{6}$/i;
export const isAccentName = (v: unknown): v is AccentName => typeof v === "string" && (ACCENTS as readonly string[]).includes(v);
export const isHexAccent = (v: unknown): v is `#${string}` => typeof v === "string" && HEX.test(v);
export const isAccent = (v: unknown): v is Accent => isAccentName(v) || isHexAccent(v);
/** An accent as it is stored: names as they are, colours as lowercase "#rrggbb". "#abc" grows to "#aabbcc". */
export function tidyAccent(v: string): Accent | null {
  const t = v.trim().toLowerCase();
  if (isAccentName(t)) return t;
  const short = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(t);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  const long = /^#?([0-9a-f]{6})$/.exec(t);
  return long ? `#${long[1]}` : null;
}

/** The accent a new printer starts with: the next one after those already in use, cycling round. */
export function nextAccent(taken: readonly string[]): AccentName {
  const counts = ACCENTS.map((a) => taken.filter((t) => t === a).length);
  const least = Math.min(...counts);
  return ACCENTS[counts.indexOf(least)]!;
}

const look = (base: ArtBase, parts: Partial<Omit<PrinterLook, "base">> = {}): PrinterLook => ({ base, extruders: 1, ams: false, spools: 1, ...parts });

/**
 * The recipe for a printer model, from its brand and the model name the
 * slicer profiles give ("Bambu Lab H2C", "Voron 2.4 350", "Snapmaker U1").
 * Models without a base of their own get the closest one.
 */
export function lookOf(brand: string, model: string): PrinterLook {
  const m = model.toLowerCase();
  const b = brand.toLowerCase();
  if (b.includes("bambu")) {
    if (/\bh2(d|c)\b/.test(m)) return look("bambu-h2", { extruders: 2, ams: true, spools: 0 });
    if (/\bh2/.test(m)) return look("bambu-h2", { ams: true, spools: 0 });
    if (/\ba1\b|a1 mini/.test(m)) return look("ender", { spools: 1 });
    return look("bambu-p2", { ams: true, spools: 0 });
  }
  if (b.includes("voron")) return /\b0(\.\d)?\b|voron 0/.test(m) ? look("voron0") : look("voron2");
  if (b.includes("snapmaker")) {
    if (/\bu1\b/.test(m)) return look("snapmaker", { spools: 4 });
    if (/\bj1\b/.test(m)) return look("snapmaker", { extruders: 2, spools: 0 });
    return look("snapmaker", { spools: 1 });
  }
  if (b.includes("prusa")) return /core ?one|\bxl\b/.test(m) ? look("prusa") : look("ender");
  if (b.includes("creality")) return look("ender");
  return look("voron2");
}
