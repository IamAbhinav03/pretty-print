/**
 * The settings the profile editor lays out by hand, slicer-style: which tab
 * each sits on, its words and its unit. Keys are the slicer's own preset keys
 * (Bambu Studio and OrcaSlicer share most; each has a few the other lacks).
 * The editor shows only the fields whose key the resolved preset sets; every
 * other key it sets goes under Others as plain text.
 */
import type { Overrides, ProfileKind, ProfileValue } from "./profiles";

export type FieldKind = "number" | "bool" | "enum" | "text";

export type ProfileField = {
  key: string;
  label: string;
  unit?: string;
  tab: string;
  kind: FieldKind;
  /** For enums: the slicer's value and the words for it. */
  options?: Array<{ value: string; label: string }>;
};

export const FILAMENT_TABS = ["Filament", "Cooling", "Advanced", "Others"] as const;
export const PROCESS_TABS = ["Quality", "Strength", "Speed", "Support", "Others"] as const;
export const OTHERS = "Others";

export const tabsFor = (kind: ProfileKind): readonly string[] => (kind === "filament" ? FILAMENT_TABS : PROCESS_TABS);

const opts = (...pairs: Array<[string, string]>) => pairs.map(([value, label]) => ({ value, label }));

const C = "°C";
const MM = "mm";
const MMS = "mm/s";
const ACC = "mm/s²";
const PCT = "%";

type Row = [key: string, label: string, kind?: FieldKind, unit?: string, options?: ProfileField["options"]];
const tab = (name: string, rows: Row[]): ProfileField[] => rows.map(([key, label, kind = "number", unit, options]) => ({ key, label, kind, unit, options, tab: name }));

const Z_HOP_TYPES = opts(["Auto Lift", "Auto"], ["Normal Lift", "Normal"], ["Slope Lift", "Slope"], ["Spiral Lift", "Spiral"]);

const FILAMENT: ProfileField[] = [
  ...tab("Filament", [
    ["nozzle_temperature", "Nozzle", "number", C],
    ["nozzle_temperature_initial_layer", "Nozzle, first layer", "number", C],
    ["nozzle_temperature_range_low", "Lowest nozzle temperature", "number", C],
    ["nozzle_temperature_range_high", "Highest nozzle temperature", "number", C],
    ["textured_plate_temp", "Bed, Textured PEI", "number", C],
    ["textured_plate_temp_initial_layer", "Bed, Textured PEI, first layer", "number", C],
    ["hot_plate_temp", "Bed, Smooth PEI / High Temp", "number", C],
    ["hot_plate_temp_initial_layer", "Bed, Smooth PEI / High Temp, first layer", "number", C],
    ["cool_plate_temp", "Bed, Cool Plate", "number", C],
    ["cool_plate_temp_initial_layer", "Bed, Cool Plate, first layer", "number", C],
    ["eng_plate_temp", "Bed, Engineering Plate", "number", C],
    ["eng_plate_temp_initial_layer", "Bed, Engineering Plate, first layer", "number", C],
    ["supertack_plate_temp", "Bed, SuperTack", "number", C],
    ["supertack_plate_temp_initial_layer", "Bed, SuperTack, first layer", "number", C],
    ["chamber_temperatures", "Chamber", "number", C],
    ["chamber_temperature", "Chamber", "number", C],
    ["filament_flow_ratio", "Flow ratio"],
    ["enable_pressure_advance", "Use pressure advance", "bool"],
    ["pressure_advance", "Pressure advance"],
    ["filament_max_volumetric_speed", "Max volumetric speed", "number", "mm³/s"],
    ["filament_density", "Density", "number", "g/cm³"],
    ["filament_diameter", "Diameter", "number", MM],
    ["filament_cost", "Cost per kg"],
  ]),
  ...tab("Cooling", [
    ["fan_min_speed", "Fan, slowest", "number", PCT],
    ["fan_max_speed", "Fan, fastest", "number", PCT],
    ["fan_cooling_layer_time", "Full fan below a layer time of", "number", "s"],
    ["slow_down_for_layer_cooling", "Slow down for short layers", "bool"],
    ["slow_down_layer_time", "Slow down below a layer time of", "number", "s"],
    ["slow_down_min_speed", "Slowest speed when slowing down", "number", MMS],
    ["close_fan_the_first_x_layers", "No fan for the first layers"],
    ["full_fan_speed_layer", "Full fan from layer"],
    ["enable_overhang_bridge_fan", "Fan on overhangs and bridges", "bool"],
    ["overhang_fan_speed", "Overhang fan", "number", PCT],
    ["overhang_fan_threshold", "Overhang fan from", "enum", undefined, opts(["0%", "Any overhang"], ["10%", "10%"], ["25%", "25%"], ["50%", "50%"], ["75%", "75%"], ["95%", "95%"])],
    ["additional_cooling_fan_speed", "Side fan", "number", PCT],
    ["reduce_fan_stop_start_freq", "Keep the fan running", "bool"],
    ["activate_air_filtration", "Air filtration", "bool"],
    ["during_print_exhaust_fan_speed", "Exhaust fan while printing", "number", PCT],
    ["complete_print_exhaust_fan_speed", "Exhaust fan when done", "number", PCT],
  ]),
  ...tab("Advanced", [
    ["filament_retraction_length", "Retraction length", "number", MM],
    ["filament_retraction_speed", "Retraction speed", "number", MMS],
    ["filament_deretraction_speed", "Deretraction speed", "number", MMS],
    ["filament_retract_restart_extra", "Extra length on restart", "number", MM],
    ["filament_retraction_minimum_travel", "Retract only on travel over", "number", MM],
    ["filament_retract_when_changing_layer", "Retract on layer change", "bool"],
    ["filament_wipe", "Wipe while retracting", "bool"],
    ["filament_wipe_distance", "Wipe distance", "number", MM],
    ["filament_retract_before_wipe", "Retract before wipe", "number", PCT],
    ["filament_z_hop", "Z-hop", "number", MM],
    ["filament_z_hop_types", "Z-hop type", "enum", undefined, Z_HOP_TYPES],
    ["filament_shrink", "Shrinkage (XY)", "text"],
    ["filament_shrinkage_compensation_z", "Shrinkage (Z)", "text"],
    ["temperature_vitrification", "Softening temperature", "number", C],
    ["filament_soluble", "Soluble", "bool"],
    ["filament_is_support", "Support material", "bool"],
    ["filament_minimal_purge_on_wipe_tower", "Least purge on the prime tower", "number", "mm³"],
  ]),
];

const SEAMS = opts(["nearest", "Nearest"], ["aligned", "Aligned"], ["back", "Back"], ["random", "Random"]);
const WALL_GEN = opts(["classic", "Classic"], ["arachne", "Arachne"]);
const IRONING = opts(["no ironing", "None"], ["top", "Top surfaces"], ["topmost", "Topmost surface"], ["solid", "All solid layers"]);
const SURFACE = opts(["concentric", "Concentric"], ["zig-zag", "Rectilinear"], ["monotonic", "Monotonic"], ["monotonicline", "Monotonic line"], ["alignedrectilinear", "Aligned rectilinear"], ["hilbertcurve", "Hilbert curve"], ["archimedeanchords", "Archimedean chords"], ["octagramspiral", "Octagram spiral"]);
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
const SUPPORT_STYLE = opts(["default", "Default"], ["grid", "Grid"], ["snug", "Snug"], ["tree_slim", "Tree slim"], ["tree_strong", "Tree strong"], ["tree_hybrid", "Tree hybrid"], ["organic", "Organic"]);
const SUPPORT_BASE = opts(["default", "Default"], ["rectilinear", "Rectilinear"], ["rectilinear-grid", "Rectilinear grid"], ["honeycomb", "Honeycomb"], ["lightning", "Lightning"], ["hollow", "Hollow"]);
const BRIM = opts(["auto_brim", "Auto"], ["brim_ears", "Mouse ears"], ["painted", "Painted"], ["outer_only", "Outside only"], ["inner_only", "Inside only"], ["outer_and_inner", "Outside and inside"], ["no_brim", "None"]);

const PROCESS: ProfileField[] = [
  ...tab("Quality", [
    ["layer_height", "Layer height", "number", MM],
    ["initial_layer_print_height", "First layer height", "number", MM],
    ["line_width", "Line width", "text", MM],
    ["initial_layer_line_width", "First layer line width", "text", MM],
    ["outer_wall_line_width", "Outer wall line width", "text", MM],
    ["inner_wall_line_width", "Inner wall line width", "text", MM],
    ["seam_position", "Seam", "enum", undefined, SEAMS],
    ["wall_generator", "Wall generator", "enum", undefined, WALL_GEN],
    ["only_one_wall_top", "Only one wall on top", "bool"],
    ["top_surface_pattern", "Top surface pattern", "enum", undefined, SURFACE],
    ["bottom_surface_pattern", "Bottom surface pattern", "enum", undefined, SURFACE],
    ["ironing_type", "Ironing", "enum", undefined, IRONING],
    ["resolution", "Resolution", "number", MM],
    ["enable_arc_fitting", "Arc fitting", "bool"],
    ["elefant_foot_compensation", "Elephant foot compensation", "number", MM],
    ["xy_hole_compensation", "Hole compensation", "number", MM],
    ["xy_contour_compensation", "Contour compensation", "number", MM],
  ]),
  ...tab("Strength", [
    ["wall_loops", "Walls"],
    ["top_shell_layers", "Top layers"],
    ["top_shell_thickness", "Least top thickness", "number", MM],
    ["bottom_shell_layers", "Bottom layers"],
    ["bottom_shell_thickness", "Least bottom thickness", "number", MM],
    ["sparse_infill_density", "Infill density", "text"],
    ["sparse_infill_pattern", "Infill pattern", "enum", undefined, INFILL],
    ["infill_direction", "Infill direction", "number", "°"],
    ["infill_wall_overlap", "Infill and wall overlap", "text"],
    ["detect_thin_wall", "Find thin walls", "bool"],
  ]),
  ...tab("Speed", [
    ["initial_layer_speed", "First layer", "number", MMS],
    ["initial_layer_infill_speed", "First layer infill", "number", MMS],
    ["outer_wall_speed", "Outer wall", "number", MMS],
    ["inner_wall_speed", "Inner wall", "number", MMS],
    ["small_perimeter_speed", "Small perimeters", "text"],
    ["sparse_infill_speed", "Infill", "number", MMS],
    ["internal_solid_infill_speed", "Solid infill", "number", MMS],
    ["top_surface_speed", "Top surface", "number", MMS],
    ["gap_infill_speed", "Gap infill", "number", MMS],
    ["bridge_speed", "Bridges", "number", MMS],
    ["support_speed", "Supports", "number", MMS],
    ["travel_speed", "Travel", "number", MMS],
    ["enable_overhang_speed", "Slow down on overhangs", "bool"],
    ["default_acceleration", "Acceleration", "number", ACC],
    ["outer_wall_acceleration", "Outer wall acceleration", "number", ACC],
    ["inner_wall_acceleration", "Inner wall acceleration", "number", ACC],
    ["top_surface_acceleration", "Top surface acceleration", "number", ACC],
    ["initial_layer_acceleration", "First layer acceleration", "number", ACC],
    ["travel_acceleration", "Travel acceleration", "number", ACC],
  ]),
  ...tab("Support", [
    ["enable_support", "Supports", "bool"],
    ["support_type", "Support type", "enum", undefined, SUPPORT_TYPE],
    ["support_style", "Support style", "enum", undefined, SUPPORT_STYLE],
    ["support_threshold_angle", "Overhang angle", "number", "°"],
    ["support_on_build_plate_only", "Only from the bed up", "bool"],
    ["support_top_z_distance", "Top gap", "number", MM],
    ["support_bottom_z_distance", "Bottom gap", "number", MM],
    ["support_object_xy_distance", "Gap to the object", "number", MM],
    ["support_interface_top_layers", "Top interface layers"],
    ["support_interface_bottom_layers", "Bottom interface layers"],
    ["support_base_pattern", "Base pattern", "enum", undefined, SUPPORT_BASE],
    ["support_base_pattern_spacing", "Base pattern spacing", "number", MM],
    ["tree_support_branch_angle", "Tree branch angle", "number", "°"],
    ["brim_type", "Brim", "enum", undefined, BRIM],
    ["brim_width", "Brim width", "number", MM],
    ["brim_object_gap", "Brim gap", "number", MM],
    ["raft_layers", "Raft layers"],
    ["skirt_loops", "Skirt loops"],
    ["skirt_distance", "Skirt distance", "number", MM],
    ["enable_prime_tower", "Prime tower", "bool"],
    ["prime_tower_width", "Prime tower width", "number", MM],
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

/** The curated fields that apply to this preset (Orca and Bambu differ), and every other key under Others as text. */
export function fieldsOf(kind: ProfileKind, keys: Iterable<string>): ProfileField[] {
  const present = new Set(keys);
  const curated = PROFILE_FIELDS[kind].filter((f) => present.has(f.key));
  const known = new Set(PROFILE_FIELDS[kind].map((f) => f.key));
  const rest = [...present]
    .filter((k) => !known.has(k) && !HIDDEN_KEYS.has(k))
    .sort()
    .map((key): ProfileField => ({ key, label: key, tab: OTHERS, kind: "text" }));
  return [...curated, ...rest];
}

/**
 * The few settings a colour of a filament profile can change, in order, with
 * the bed temperatures grouped under their own heading. Only those the
 * resolved preset sets are shown.
 */
export const COLOUR_GROUPS: ReadonlyArray<{ title: string | null; keys: readonly string[] }> = [
  { title: null, keys: ["enable_pressure_advance", "pressure_advance", "filament_flow_ratio", "nozzle_temperature", "nozzle_temperature_initial_layer"] },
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
export function colourGroupsOf(keys: Iterable<string>): Array<{ title: string | null; fields: ProfileField[] }> {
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
