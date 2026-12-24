/*
 * Colour families for filtering the history: spools come in endless exact
 * shades ("#f72323", "#8bd5ee"), people look for "red" or "blue".
 */

export const COLOUR_FAMILIES = [
  { id: "black", label: "Black", swatch: "#1d1d1f" },
  { id: "grey", label: "Grey", swatch: "#8e8e93" },
  { id: "white", label: "White", swatch: "#f5f5f2" },
  { id: "red", label: "Red", swatch: "#e0301e" },
  { id: "orange", label: "Orange", swatch: "#f08a24" },
  { id: "yellow", label: "Yellow", swatch: "#f5d327" },
  { id: "green", label: "Green", swatch: "#3aa655" },
  { id: "teal", label: "Teal", swatch: "#1fa9a4" },
  { id: "blue", label: "Blue", swatch: "#2f6fdb" },
  { id: "purple", label: "Purple", swatch: "#8a4fd1" },
  { id: "pink", label: "Pink", swatch: "#f06aa7" },
  { id: "brown", label: "Brown", swatch: "#8a5a35" },
] as const;

export type ColourFamily = (typeof COLOUR_FAMILIES)[number]["id"];
export const COLOUR_FAMILY_IDS = COLOUR_FAMILIES.map((f) => f.id) as ColourFamily[];

/** The family of "#rrggbb" (alpha ignored); null when it is not a colour. */
export function familyOf(hex: string | null | undefined): ColourFamily | null {
  const m = typeof hex === "string" ? /^#?([0-9a-f]{6})/i.exec(hex.trim()) : null;
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;

  if (l < 0.16) return "black";
  if (l > 0.9) return "white";
  if (s < 0.18 || d < 0.08) return l < 0.3 ? "black" : l > 0.82 ? "white" : "grey";
  // Creams and ivories: very light, little colour.
  if (l > 0.8 && d < 0.22) return "white";
  // Dark oranges and reds read as brown.
  if (h >= 10 && h < 50 && l < 0.42) return "brown";
  // A light red on the pink side (rose) is pink; a very light one either side is too.
  if (h >= 345 && l > 0.6) return "pink";
  if (h < 12 || h >= 345) return l > 0.75 ? "pink" : "red";
  if (h < 42) return "orange";
  if (h < 70) return "yellow";
  if (h < 160) return "green";
  if (h < 195) return "teal";
  if (h < 245) return "blue";
  if (h < 290) return "purple";
  return "pink";
}
