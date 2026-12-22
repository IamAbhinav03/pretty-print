import { z } from "zod";

/**
 * The print settings the admin chooses per plate, in plain words, and how
 * each maps onto a Bambu Studio process key. Everything not listed here
 * comes from the process preset (layer height family, speeds, temperatures).
 *
 * Kept free of "@/" imports: the database schema imports its types and
 * drizzle-kit loads that without the app's path aliases.
 */

export const SUPPORT_MODES = [
  { value: "off", label: "Off", hint: "No supports, even where painted." },
  { value: "auto", label: "Auto", hint: "Normal supports under every overhang, minus blocked areas." },
  { value: "tree", label: "Tree", hint: "Branching supports: less plastic, easier to remove." },
  { value: "painted", label: "Painted only", hint: "Only where you painted enforcers." },
  { value: "painted-tree", label: "Painted trees", hint: "Tree supports only where you painted enforcers." },
] as const;

export const INFILL_PATTERNS = [
  { value: "grid", label: "Grid" },
  { value: "gyroid", label: "Gyroid" },
  { value: "cubic", label: "Cubic" },
  { value: "honeycomb", label: "Honeycomb" },
  { value: "triangles", label: "Triangles" },
  { value: "zig-zag", label: "Rectilinear" },
  { value: "adaptivecubic", label: "Adaptive cubic" },
  { value: "lightning", label: "Lightning" },
] as const;

export const BRIM_MODES = [
  { value: "auto_brim", label: "Auto" },
  { value: "no_brim", label: "None" },
  { value: "outer_only", label: "Outer" },
  { value: "brim_ears", label: "Ears" },
] as const;

export const BED_TYPES = ["Textured PEI Plate", "Cool Plate", "Engineering Plate", "High Temp Plate"] as const;

export type BedType = (typeof BED_TYPES)[number];
/** The sheet a printer is assumed to have unless told otherwise. */
export const DEFAULT_BED_TYPE: BedType = "Textured PEI Plate";
/** A known bed type, or the default for blank or unknown ones. */
export const bedTypeOf = (v: string | null | undefined): BedType => BED_TYPES.find((b) => b === v) ?? DEFAULT_BED_TYPE;

const values = <T extends readonly { value: string }[]>(list: T) =>
  list.map((o) => o.value) as unknown as [T[number]["value"], ...T[number]["value"][]];

export const PrintSettingsSchema = z.object({
  wallLoops: z.number().int().min(1).max(12),
  topShells: z.number().int().min(0).max(20),
  bottomShells: z.number().int().min(0).max(20),
  infillDensity: z.number().int().min(0).max(100),
  infillPattern: z.enum(values(INFILL_PATTERNS)),
  support: z.enum(values(SUPPORT_MODES)),
  supportAngle: z.number().int().min(0).max(90),
  supportBuildPlateOnly: z.boolean(),
  brim: z.enum(values(BRIM_MODES)),
  brimWidth: z.number().min(0).max(30),
  raftLayers: z.number().int().min(0).max(10),
});

export type PrintSettings = z.infer<typeof PrintSettingsSchema>;

/** Matches the stock 0.20 mm Standard profile, so "no changes" means no changes. */
export const DEFAULT_SETTINGS: PrintSettings = {
  wallLoops: 2,
  topShells: 5,
  bottomShells: 3,
  infillDensity: 15,
  infillPattern: "grid",
  support: "off",
  supportAngle: 30,
  supportBuildPlateOnly: false,
  brim: "auto_brim",
  brimWidth: 5,
  raftLayers: 0,
};

/** Plain settings → Bambu process keys, as strings the way presets store them. */
export function toBambuOverrides(s: PrintSettings): Record<string, string> {
  const support: Record<PrintSettings["support"], Record<string, string>> = {
    off: { enable_support: "0" },
    auto: { enable_support: "1", support_type: "normal(auto)" },
    tree: { enable_support: "1", support_type: "tree(auto)" },
    painted: { enable_support: "1", support_type: "normal(manual)" },
    "painted-tree": { enable_support: "1", support_type: "tree(manual)" },
  };
  return {
    wall_loops: String(s.wallLoops),
    top_shell_layers: String(s.topShells),
    bottom_shell_layers: String(s.bottomShells),
    sparse_infill_density: `${s.infillDensity}%`,
    sparse_infill_pattern: s.infillPattern,
    ...support[s.support],
    support_threshold_angle: String(s.supportAngle),
    support_on_build_plate_only: s.supportBuildPlateOnly ? "1" : "0",
    brim_type: s.brim,
    brim_width: String(s.brimWidth),
    raft_layers: String(s.raftLayers),
  };
}

const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const toNumber = (v: unknown) => {
  const raw = first(v);
  if (raw === undefined || raw === null || String(raw).trim() === "") return null;
  const n = Number.parseFloat(String(raw));
  return Number.isFinite(n) ? n : null;
};
const toInt = (v: unknown, min: number, max: number) => {
  const n = toNumber(v);
  return n === null ? null : Math.min(max, Math.max(min, Math.round(n)));
};

/** Other slicers' infill names → the closest of ours. */
const PATTERN_ALIASES: Record<string, PrintSettings["infillPattern"]> = {
  rectilinear: "zig-zag",
  line: "zig-zag",
  alignedrectilinear: "zig-zag",
  "zig-zag": "zig-zag",
  crosshatch: "grid",
  concentric: "grid",
  "3dhoneycomb": "honeycomb",
  tpmsd: "gyroid",
  tpmsfk: "gyroid",
  supportcubic: "cubic",
  quartercubic: "cubic",
};

/**
 * The reverse of toBambuOverrides: what a process preset (its keys resolved
 * through its inherits chain, as strings or one-item lists) says, in the plain
 * settings. Anything missing or unreadable keeps `base` (the stock defaults).
 */
export function settingsFromPreset(raw: Record<string, unknown>, base: PrintSettings = DEFAULT_SETTINGS): PrintSettings {
  const out: PrintSettings = { ...base };
  out.wallLoops = toInt(raw.wall_loops, 1, 12) ?? out.wallLoops;
  out.topShells = toInt(raw.top_shell_layers, 0, 20) ?? out.topShells;
  out.bottomShells = toInt(raw.bottom_shell_layers, 0, 20) ?? out.bottomShells;
  out.infillDensity = toInt(raw.sparse_infill_density, 0, 100) ?? out.infillDensity;
  const pattern = String(first(raw.sparse_infill_pattern) ?? "").toLowerCase();
  const known = INFILL_PATTERNS.find((p) => p.value === pattern)?.value;
  out.infillPattern = known ?? PATTERN_ALIASES[pattern] ?? out.infillPattern;

  const enable = String(first(raw.enable_support) ?? "");
  if (enable === "0" || enable === "false") out.support = "off";
  else if (enable === "1" || enable === "true") {
    const type = String(first(raw.support_type) ?? "normal(auto)").toLowerCase();
    // Hand-painted only: painted (normal) or painted trees; otherwise tree or normal.
    out.support = type.includes("manual") ? (type.startsWith("tree") ? "painted-tree" : "painted") : type.startsWith("tree") ? "tree" : "auto";
  }
  out.supportAngle = toInt(raw.support_threshold_angle, 0, 90) ?? out.supportAngle;
  const plateOnly = String(first(raw.support_on_build_plate_only) ?? "");
  if (plateOnly === "1" || plateOnly === "true") out.supportBuildPlateOnly = true;
  else if (plateOnly === "0" || plateOnly === "false") out.supportBuildPlateOnly = false;
  const brim = String(first(raw.brim_type) ?? "");
  out.brim = BRIM_MODES.find((b) => b.value === brim)?.value ?? (brim === "inner_only" || brim === "outer_and_inner" ? "outer_only" : out.brim);
  const width = toNumber(raw.brim_width);
  if (width !== null) out.brimWidth = Math.min(30, Math.max(0, width));
  out.raftLayers = toInt(raw.raft_layers, 0, 10) ?? out.raftLayers;
  return out;
}

/** One line for lists: "2 walls · 15% grid · tree supports · auto brim". */
export function describeSettings(s: PrintSettings) {
  const parts = [`${s.wallLoops} walls`, `${s.infillDensity}% ${INFILL_PATTERNS.find((p) => p.value === s.infillPattern)?.label.toLowerCase() ?? s.infillPattern}`];
  parts.push(s.support === "off" ? "no supports" : `${SUPPORT_MODES.find((m) => m.value === s.support)?.label.toLowerCase()} supports`);
  if (s.raftLayers > 0) parts.push(`${s.raftLayers}-layer raft`);
  else parts.push(`${BRIM_MODES.find((b) => b.value === s.brim)?.label.toLowerCase()} brim`);
  return parts.join(" · ");
}

/**
 * Where a job's copies sit on the plate. Every copy shares the orientation
 * and the support paint; each has its own matrix, so its own spot.
 *
 * A matrix is a column-major 4×4: canonical mesh (mm, Z up) → bed (mm, Z up,
 * front-left origin).
 */
export type PlateObjectPlacement = {
  /** One per copy. Missing on plates made before copies had their own spots. */
  matrices?: number[][];
  /** Older plates: one matrix for the job; the slicer spread the copies out. */
  matrix?: number[];
  paint: { enforce: number[]; block: number[] };
};

/** One matrix per copy the plate knows the spot of (just one for older plates). */
export function copyMatrices(placement: PlateObjectPlacement): number[][] {
  if (placement.matrices?.length) return placement.matrices;
  return placement.matrix ? [placement.matrix] : [];
}
