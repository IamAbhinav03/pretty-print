/** The loud colours a picture can sit on. */
const PANELS = { yellow: "#ffd23f", sky: "#8fa0ff", pink: "#ff7dab", mint: "#4fd8bf", orange: "#ff9a52", violet: "#bba4ff" };

/**
 * What to put behind a print so it stands out: a colour from the other side
 * of the wheel, and never close to the plastic itself.
 */
export function panelFor(hex: string | null | undefined): string {
  const n = parseInt((hex ?? "").replace("#", ""), 16);
  if (!hex || Number.isNaN(n)) return PANELS.sky;
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const most = Math.max(r, g, b);
  const least = Math.min(r, g, b);
  // Black, white and grey go with anything: give each its own.
  if (most - least < 36) return most < 90 ? PANELS.yellow : most > 215 ? PANELS.sky : PANELS.pink;
  const spread = most - least;
  const hue = (60 * (most === r ? (g - b) / spread : most === g ? 2 + (b - r) / spread : 4 + (r - g) / spread) + 360) % 360;
  if (hue < 18 || hue >= 330) return PANELS.mint; // red
  if (hue < 40) return PANELS.sky; // orange
  if (hue < 70) return PANELS.violet; // yellow
  if (hue < 170) return PANELS.pink; // green
  if (hue < 250) return PANELS.yellow; // blue
  return PANELS.mint; // purple
}
