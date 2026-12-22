import type { AmsTray } from "./printer-state";

/** Filament types that print with each other's settings closely enough to count as a match. */
const FAMILY: Record<string, string> = {
  PLA: "PLA",
  "PLA-S": "PLA",
  "PLA-CF": "PLA",
  "PLA+": "PLA",
  PETG: "PETG",
  "PETG-CF": "PETG",
  ABS: "ABS",
  ASA: "ASA",
  TPU: "TPU",
  PA: "PA",
  PC: "PC",
};

export const family = (type: string | null) => (type ? (FAMILY[type.toUpperCase()] ?? type.toUpperCase()) : null);

/** Two filament types print with each other's settings closely enough (any PLA with any PLA). False when either is not known. */
export const sameFamily = (a: string | null | undefined, b: string | null | undefined) => Boolean(a && b) && family(a!) === family(b!);

function rgb(hex: string) {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
}

/** Rough perceptual distance between two colours (redmean). */
export function colourDistance(a: string, b: string) {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  const rm = (r1 + r2) / 2;
  return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2);
}

/**
 * The loaded tray that best fits a plate: same material family first, then
 * nearest colour. Null when nothing of that material is loaded.
 */
export function bestTray(trays: AmsTray[], material: string, colourHex: string): AmsTray | null {
  const want = family(material);
  const candidates = trays.filter((t) => t.type && family(t.type) === want);
  if (candidates.length === 0) return null;
  return candidates
    .map((t) => ({ t, d: t.colour ? colourDistance(t.colour, colourHex) : 999 }))
    .sort((x, y) => x.d - y.d)[0]!.t;
}

/** Whether a loaded tray is a sensible choice for a plate, and if not, why not. */
export function trayWarning(tray: AmsTray | null | undefined, material: string, colourHex: string): string | null {
  if (!tray) return null;
  if (family(tray.type) !== family(material)) return `That tray holds ${tray.type}, but the plate was sliced for ${material}.`;
  if (tray.colour && colourDistance(tray.colour, colourHex) > 180) return "That tray's colour is quite different from the plate's.";
  return null;
}
