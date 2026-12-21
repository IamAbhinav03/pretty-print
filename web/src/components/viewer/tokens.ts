/**
 * Canvas colours come from the design tokens in globals.css, read once with
 * getComputedStyle, with the same hex as a fallback. Browser only.
 */

const FALLBACK = {
  cream: "#fff6e9",
  cream2: "#f6e7ce",
  cream3: "#eddaba",
  porcelain: "#ffffff",
  ink: "#221a14",
  ink2: "#55483e",
  ink3: "#6b5d51",
  cherry: "#e4322f",
  cherryDk: "#b7231f",
  cherryWash: "#fce0dc",
  aqua: "#14b3ae",
  aquaDk: "#0a807c",
  aquaWash: "#d3f2f0",
  sun: "#f5b227",
  mint: "#35b073",
  chrome: "#cdd4d9",
  chromeDk: "#98a3ab",
  fontMono: '"Courier Prime", ui-monospace, monospace',
};

export type ViewerTokens = typeof FALLBACK;

const VARS: Record<keyof ViewerTokens, string> = {
  cream: "--color-cream",
  cream2: "--color-cream-2",
  cream3: "--color-cream-3",
  porcelain: "--color-porcelain",
  ink: "--color-ink",
  ink2: "--color-ink-2",
  ink3: "--color-ink-3",
  cherry: "--color-cherry",
  cherryDk: "--color-cherry-dk",
  cherryWash: "--color-cherry-wash",
  aqua: "--color-aqua",
  aquaDk: "--color-aqua-dk",
  aquaWash: "--color-aqua-wash",
  sun: "--color-sun",
  mint: "--color-mint",
  chrome: "--color-chrome",
  chromeDk: "--color-chrome-dk",
  fontMono: "--font-mono",
};

let cached: ViewerTokens | null = null;

export function readTokens(): ViewerTokens {
  if (cached) return cached;
  if (typeof window === "undefined") return FALLBACK;
  const style = getComputedStyle(document.documentElement);
  const out = { ...FALLBACK };
  for (const key of Object.keys(VARS) as (keyof ViewerTokens)[]) {
    const value = style.getPropertyValue(VARS[key]).trim();
    if (value) out[key] = value;
  }
  cached = out;
  return out;
}

/** True when the visitor asked for less motion. */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
