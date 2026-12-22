/*
 * What each extrusion is for, as Bambu Studio (and PrusaSlicer / Orca) name
 * them in G-code comments, and how the preview groups and colours them.
 */

export type FeatureGroup = "outer" | "inner" | "overhang" | "infill" | "solid" | "skin" | "bridge" | "support" | "brim" | "tower" | "other";

/** By id: the id is an index into this list, and is what the parser stores per segment. */
export const FEATURES: ReadonlyArray<{ name: string; group: FeatureGroup }> = [
  { name: "Outer wall", group: "outer" },
  { name: "Inner wall", group: "inner" },
  { name: "Overhang wall", group: "overhang" },
  { name: "Sparse infill", group: "infill" },
  { name: "Internal solid infill", group: "solid" },
  { name: "Top surface", group: "skin" },
  { name: "Bottom surface", group: "skin" },
  { name: "Bridge", group: "bridge" },
  { name: "Gap infill", group: "solid" },
  { name: "Floating vertical shell", group: "solid" },
  { name: "Ironing", group: "skin" },
  { name: "Support", group: "support" },
  { name: "Support interface", group: "support" },
  { name: "Support transition", group: "support" },
  { name: "Skirt", group: "brim" },
  { name: "Brim", group: "brim" },
  { name: "Prime tower", group: "tower" },
  { name: "Other", group: "other" },
];

export const OTHER_FEATURE = FEATURES.length - 1;

const ALIASES: Record<string, number> = {
  "outer wall": 0,
  "external perimeter": 0,
  "inner wall": 1,
  perimeter: 1,
  "overhang wall": 2,
  "overhang perimeter": 2,
  "sparse infill": 3,
  "internal infill": 3,
  infill: 3,
  "internal solid infill": 4,
  "solid infill": 4,
  "top surface": 5,
  "top solid infill": 5,
  "bottom surface": 6,
  "bottom solid infill": 6,
  bridge: 7,
  "internal bridge": 7,
  "bridge infill": 7,
  "gap infill": 8,
  "gap fill": 8,
  "floating vertical shell": 9,
  ironing: 10,
  support: 11,
  "support material": 11,
  "support interface": 12,
  "support material interface": 12,
  "support transition": 13,
  skirt: 14,
  "skirt/brim": 14,
  brim: 15,
  "prime tower": 16,
  "wipe tower": 16,
};

/** "Inner wall" (any case) → its id; anything unknown is Other. */
export function featureId(name: string): number {
  return ALIASES[name.trim().toLowerCase()] ?? OTHER_FEATURE;
}

/** The legend, in the order it is shown, with each group's marker colour. */
export const GROUPS: ReadonlyArray<{ group: FeatureGroup; label: string; colour: string }> = [
  { group: "outer", label: "Outer wall", colour: "#ff7a1a" },
  { group: "inner", label: "Inner wall", colour: "#ffd23f" },
  { group: "overhang", label: "Overhangs", colour: "#2f4bff" },
  { group: "infill", label: "Infill", colour: "#ff3d7f" },
  { group: "solid", label: "Solid infill", colour: "#a88bff" },
  { group: "skin", label: "Top and bottom", colour: "#00c2a0" },
  { group: "bridge", label: "Bridges", colour: "#8fa0ff" },
  { group: "support", label: "Supports", colour: "#9a94b8" },
  { group: "brim", label: "Brim and skirt", colour: "#5cc8e6" },
  { group: "tower", label: "Prime tower", colour: "#c9b8ff" },
  { group: "other", label: "Other", colour: "#cfc9e6" },
];

export const GROUP_OF = FEATURES.map((f) => f.group);
export const COLOUR_OF_GROUP = Object.fromEntries(GROUPS.map((g) => [g.group, g.colour])) as Record<FeatureGroup, string>;
