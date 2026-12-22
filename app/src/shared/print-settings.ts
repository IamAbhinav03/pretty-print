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
