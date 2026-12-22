import { Sprite, type Palette } from "./sprite";

/**
 * The mark: a little pixel printer, navy frame and glass door, an orange
 * toolhead over an orange print. 16×16, so it is crisp at 16, 32, 48 px.
 * The web icons in /public are made from this grid.
 */
export const LOGO_GRID = [
  ".oooooooooooooo.",
  "oooooooooooooooo",
  "oowwwwwwwwwwwgoo",
  "oommmmaaaammmmoo",
  "oowwwwaaaawwgwoo",
  "oowwwwwoowwgwwoo",
  "oowwwwwwwwwwwwoo",
  "oowwwppppppwwwoo",
  "oowwwaaaaaawwwoo",
  "oowwwaaaaaawwwoo",
  "oossssssssssssoo",
  "oooooooooooooooo",
  "oowwwooooooaaooo",
  "oooooooooooooooo",
  ".oooooooooooooo.",
  ".oo..........oo.",
] as const;

export const LOGO_PALETTE: Record<"light" | "dark", Palette> = {
  // On the lavender page and on white.
  light: { o: "#17172b", w: "#ffffff", g: "#dfe6fb", a: "#f2552c", p: "#ff9270", m: "#8a89a3", s: "#c4c1d6" },
  // On the night sidebar: a light frame around a dark glass.
  dark: { o: "#ecebf5", w: "#2c2b46", g: "#3a3d63", a: "#f2552c", p: "#ff9270", m: "#6e6d8a", s: "#8a89a3" },
};

/**
 * The Pretty Print mark, and its name with `withName`. `size` is the mark's
 * width in px: keep it a multiple of 16 so every pixel stays square.
 */
export function Logo({ size = 32, withName, tone = "light", className = "" }: { size?: number; withName?: boolean; tone?: "light" | "dark"; className?: string }) {
  const mark = <Sprite grid={LOGO_GRID} palette={LOGO_PALETTE[tone]} size={size} title={withName ? undefined : "Pretty Print"} className="flex-none" />;
  if (!withName) return <span className={`inline-flex ${className}`}>{mark}</span>;
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {mark}
      <span className={`font-pixel leading-none ${tone === "dark" ? "text-white" : "text-text"}`} style={{ fontSize: Math.max(16, size * 0.62) }}>
        Pretty Print
      </span>
    </span>
  );
}
