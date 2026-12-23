/**
 * The settings the profile editor lays out by hand, slicer-style: which tab
 * and group each sits in, its words and its unit. Keys are the slicer's own
 * preset keys (Bambu Studio and OrcaSlicer share most; each has a few the
 * other lacks). Only what makerspace admins actually tune is curated; the
 * editor shows the curated fields the resolved preset sets, and every other
 * key it sets goes under "All settings" as plain text, so nothing is lost.
 */
import type { Overrides, ProfileKind, ProfileValue } from "./profiles";

export type FieldKind = "number" | "bool" | "enum" | "text";

export type ProfileField = {
  key: string;
  label: string;
  unit?: string;
  tab: string;
  /** The small labelled group within its tab ("Temperature", "Flow"…). Empty under All settings. */
  group: string;
  kind: FieldKind;
  /** For enums: the slicer's value and the words for it. */
  options?: Array<{ value: string; label: string }>;
};

/** The last tab: every key the preset sets that is not curated, by its slicer key. */
export const OTHERS = "All settings";
export const FILAMENT_TABS = ["Filament", "Cooling", "Retraction", OTHERS] as const;
export const PROCESS_TABS = ["Quality", "Speed", "Support", OTHERS] as const;

export const tabsFor = (kind: ProfileKind): readonly string[] => (kind === "filament" ? FILAMENT_TABS : PROCESS_TABS);

const opts = (...pairs: Array<[string, string]>) => pairs.map(([value, label]) => ({ value, label }));

const C = "°C";
const MM = "mm";
const MMS = "mm/s";
const PCT = "%";

type Row = [key: string, label: string, kind?: FieldKind, unit?: string, options?: ProfileField["options"]];
const group = (tab: string, name: string, rows: Row[]): ProfileField[] =>
  rows.map(([key, label, kind = "number", unit, options]) => ({ key, label, kind, unit, options, tab, group: name }));

const FILAMENT: ProfileField[] = [
  ...group("Filament", "Temperature", [
    ["nozzle_temperature", "Nozzle", "number", C],
    ["nozzle_temperature_initial_layer", "Nozzle, first layer", "number", C],
  ]),
  // In pairs, so on a wide screen each plate's two temperatures sit side by side.
  ...group("Filament", "Bed", [
    ["textured_plate_temp", "Textured PEI", "number", C],
    ["textured_plate_temp_initial_layer", "Textured PEI, first layer", "number", C],
    ["hot_plate_temp", "Smooth PEI", "number", C],
    ["hot_plate_temp_initial_layer", "Smooth PEI, first layer", "number", C],
    ["cool_plate_temp", "Cool Plate", "number", C],
    ["cool_plate_temp_initial_layer", "Cool Plate, first layer", "number", C],
    ["eng_plate_temp", "Engineering Plate", "number", C],
    ["eng_plate_temp_initial_layer", "Engineering Plate, first layer", "number", C],
    ["supertack_plate_temp", "SuperTack", "number", C],
    ["supertack_plate_temp_initial_layer", "SuperTack, first layer", "number", C],
  ]),
  ...group("Filament", "Flow", [
    ["filament_flow_ratio", "Flow ratio"],
    ["filament_max_volumetric_speed", "Max volumetric speed", "number", "mm³/s"],
  ]),
  ...group("Filament", "Pressure advance", [
    ["enable_pressure_advance", "Use pressure advance", "bool"],
    ["pressure_advance", "Pressure advance"],
  ]),
  ...group("Cooling", "Fan", [
    ["fan_min_speed", "Slowest", "number", PCT],
    ["fan_max_speed", "Fastest", "number", PCT],
    ["overhang_fan_speed", "On overhangs", "number", PCT],
  ]),
  ...group("Cooling", "Short layers", [["slow_down_layer_time", "Slow down below a layer time of", "number", "s"]]),
  ...group("Retraction", "Retraction", [
    ["filament_retraction_length", "Length", "number", MM],
    ["filament_z_hop", "Z-hop", "number", MM],
  ]),
];

const INFILL = opts(
  ["grid", "Grid"],
  ["gyroid", "Gyroid"],
  ["cubic", "Cubic"],
  ["adaptivecubic", "Adaptive cubic"],
  ["line", "Line"],
  ["zig-zag", "Rectilinear"],
  ["alignedrectilinear", "Aligned rectilinear"],
  ["triangles", "Triangles"],
  ["tri-hexagon", "Tri-hexagon"],
  ["honeycomb", "Honeycomb"],
  ["3dhoneycomb", "3D honeycomb"],
  ["lightning", "Lightning"],
  ["crosshatch", "Cross hatch"],
  ["supportcubic", "Support cubic"],
  ["concentric", "Concentric"],
  ["hilbertcurve", "Hilbert curve"],
  ["archimedeanchords", "Archimedean chords"],
  ["octagramspiral", "Octagram spiral"],
);
const SUPPORT_TYPE = opts(["normal(auto)", "Normal (auto)"], ["tree(auto)", "Tree (auto)"], ["normal(manual)", "Normal (painted)"], ["tree(manual)", "Tree (painted)"]);
const BRIM = opts(["auto_brim", "Auto"], ["brim_ears", "Mouse ears"], ["painted", "Painted"], ["outer_only", "Outside only"], ["inner_only", "Inside only"], ["outer_and_inner", "Outside and inside"], ["no_brim", "None"]);

const PROCESS: ProfileField[] = [
  ...group("Quality", "Layers", [
    ["layer_height", "Layer height", "number", MM],
    ["initial_layer_print_height", "First layer height", "number", MM],
  ]),
  ...group("Quality", "Walls", [
    ["wall_loops", "Walls"],
    ["top_shell_layers", "Top layers"],
    ["bottom_shell_layers", "Bottom layers"],
  ]),
  ...group("Quality", "Infill", [
    ["sparse_infill_density", "Density", "text"],
    ["sparse_infill_pattern", "Pattern", "enum", undefined, INFILL],
  ]),
  ...group("Speed", "Speed", [
    ["outer_wall_speed", "Outer wall", "number", MMS],
    ["inner_wall_speed", "Inner wall", "number", MMS],
    ["sparse_infill_speed", "Infill", "number", MMS],
  ]),
  ...group("Support", "Supports", [
    ["enable_support", "Supports", "bool"],
    ["support_type", "Type", "enum", undefined, SUPPORT_TYPE],
    ["support_threshold_angle", "Overhang angle", "number", "°"],
  ]),
  ...group("Support", "Brim", [
    ["brim_type", "Brim", "enum", undefined, BRIM],
    ["brim_width", "Width", "number", MM],
  ]),
];

export const PROFILE_FIELDS: Record<ProfileKind, ProfileField[]> = { filament: FILAMENT, process: PROCESS };

/** Bookkeeping keys a preset carries that are not settings, or that would break it if changed here. */
export const HIDDEN_KEYS = new Set([
  "name",
  "inherits",
  "from",
  "setting_id",
  "base_id",
  "filament_id",
  "filament_settings_id",
  "print_settings_id",
  "instantiation",
  "is_custom_defined",
  "version",
  "type",
  "compatible_printers",
  "compatible_printers_condition",
  "compatible_prints",
  "compatible_prints_condition",
]);

/** The curated fields that apply to this preset (Orca and Bambu differ), and every other key under All settings as text. */
/**
 * Settings the slicers fill in from their own built-in defaults, so stock presets leave them out (Bambu Studio and
 * OrcaSlicer alike). Without them the editor would never show pressure advance. Per-filament keys are lists, one per
 * extruder variant, so a missing one is made as long as the preset's own lists.
 */
const SLICER_DEFAULTS: Record<ProfileKind, Record<string, string>> = {
  filament: { enable_pressure_advance: "0", pressure_advance: "0.02" },
  process: {},
};

/** The resolved preset with the slicer's built-in defaults for the keys it leaves out. */
export function withSlicerDefaults(kind: ProfileKind, values: Overrides): Overrides {
  const missing = Object.entries(SLICER_DEFAULTS[kind]).filter(([k]) => !(k in values));
  if (missing.length === 0) return values;
  const like = values.filament_extruder_variant ?? values.nozzle_temperature;
  const n = Array.isArray(like) ? Math.max(1, like.length) : 1;
  const out: Overrides = { ...values };
  for (const [k, v] of missing) out[k] = kind === "filament" ? Array.from({ length: n }, () => v) : v;
  return out;
}

export function fieldsOf(kind: ProfileKind, keys: Iterable<string>): ProfileField[] {
  const present = new Set(keys);
  const curated = PROFILE_FIELDS[kind].filter((f) => present.has(f.key));
  const known = new Set(PROFILE_FIELDS[kind].map((f) => f.key));
  const rest = [...present]
    .filter((k) => !known.has(k) && !HIDDEN_KEYS.has(k))
    .sort()
    .map((key): ProfileField => ({ key, label: key, tab: OTHERS, group: "", kind: "text" }));
  return [...curated, ...rest];
}

/**
 * The few settings a colour of a filament profile can change, in order, in
 * small labelled groups like the profile's own tabs. Only those the resolved
 * preset sets are shown. Every key here is a curated filament field.
 */
export const COLOUR_GROUPS: ReadonlyArray<{ title: string; keys: readonly string[] }> = [
  { title: "Pressure advance", keys: ["enable_pressure_advance", "pressure_advance"] },
  { title: "Flow", keys: ["filament_flow_ratio"] },
  { title: "Temperature", keys: ["nozzle_temperature", "nozzle_temperature_initial_layer"] },
  {
    title: "Bed",
    keys: [
      "textured_plate_temp",
      "textured_plate_temp_initial_layer",
      "hot_plate_temp",
      "hot_plate_temp_initial_layer",
      "cool_plate_temp",
      "cool_plate_temp_initial_layer",
      "eng_plate_temp",
      "eng_plate_temp_initial_layer",
    ],
  },
];

/** The colour editor's groups, keeping only the fields this preset sets. */
export function colourGroupsOf(keys: Iterable<string>): Array<{ title: string; fields: ProfileField[] }> {
  const present = new Set(keys);
  const byKey = new Map(FILAMENT.map((f) => [f.key, f]));
  return COLOUR_GROUPS.map((g) => ({ title: g.title, fields: g.keys.flatMap((k) => (present.has(k) && byKey.has(k) ? [byKey.get(k)!] : [])) })).filter((g) => g.fields.length > 0);
}

/* ---------- values ---------- */

/** "220" and ["220"] differ in shape; two values are the same only when both shape and contents match. */
export function sameValue(a: ProfileValue | undefined, b: ProfileValue | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (!Array.isArray(a)) return a === b;
  const bb = b as string[];
  return a.length === bb.length && a.every((x, i) => x === bb[i]);
}

/** A per-extruder value whose elements differ: each gets its own box. */
export const isSplit = (v: ProfileValue | undefined): v is string[] => Array.isArray(v) && v.length > 1 && v.some((x) => x !== v[0]);

/** The one value to show for a key: the first element of an array. */
export const firstOf = (v: ProfileValue | undefined): string => (v === undefined ? "" : Array.isArray(v) ? (v[0] ?? "") : v);

/** `text` written in the shape of `like`: every element of an array, or the plain string. */
export function writeAll(like: ProfileValue | undefined, text: string): ProfileValue {
  return Array.isArray(like) ? like.map(() => text) : text;
}

/** One element of an array changed. */
export function writeAt(like: string[], index: number, text: string): string[] {
  return like.map((x, i) => (i === index ? text : x));
}

/** Only what differs from what it inherits: what Save sends. */
export function diffOverrides(inherited: Overrides, edited: Overrides): Overrides {
  const out: Overrides = {};
  for (const [key, value] of Object.entries(edited)) if (!sameValue(value, inherited[key])) out[key] = value;
  return out;
}

/** A number box's value is fine: a number, a percentage, or "nil" (not set, the slicer uses its own). */
export const isNumberText = (text: string) => /^\s*-?(\d+\.?\d*|\.\d+)\s*%?\s*$/.test(text) || text.trim() === "nil";

/** On / off as the slicer writes it. */
export const isOn = (text: string) => text === "1" || text.toLowerCase() === "true";
