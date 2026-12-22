import { memo, type CSSProperties } from "react";

/*
 * Pixel art from text. A grid is a list of equal-length rows; each character
 * is one pixel, looked up in a palette. "." and " " are see-through.
 *
 *   const SPOOL = [
 *     ".oooo.",
 *     "oabbao",
 *     ...
 *   ];
 *   <Sprite grid={SPOOL} palette={{ o: "#17172b", a: "#f2552c", b: "#fff" }} scale={3} />
 *
 * Grids render as one SVG <path> per colour, built from horizontal runs, so
 * even a big scene is a handful of elements. Paths are cached by grid and
 * palette.
 */

export type Grid = readonly string[];
/** Character to CSS colour. Characters not in the palette are see-through. */
export type Palette = Readonly<Record<string, string>>;

const CLEAR = new Set([".", " "]);

export type Layer = { fill: string; d: string };

const cache = new Map<string, Layer[]>();

/** The grid as SVG path data, one entry per colour. Offsets move every pixel. */
export function toLayers(grid: Grid, palette: Palette, ox = 0, oy = 0): Layer[] {
  const key = `${ox},${oy}|${JSON.stringify(palette)}|${grid.join("\n")}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const byFill = new Map<string, string[]>();
  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x]!;
      if (CLEAR.has(ch) || !(ch in palette)) {
        x += 1;
        continue;
      }
      let end = x + 1;
      while (end < row.length && row[end] === ch) end += 1;
      const fill = palette[ch]!;
      let parts = byFill.get(fill);
      if (!parts) byFill.set(fill, (parts = []));
      parts.push(`M${x + ox} ${y + oy}h${end - x}v1h${x - end}z`);
      x = end;
    }
  });
  const layers = [...byFill].map(([fill, parts]) => ({ fill, d: parts.join("") }));
  if (cache.size > 4000) cache.clear();
  cache.set(key, layers);
  return layers;
}

export const gridWidth = (grid: Grid) => Math.max(0, ...grid.map((r) => r.length));

/** The <path>s for a grid, to put inside your own <svg>. */
export function SpritePaths({ grid, palette, x = 0, y = 0 }: { grid: Grid; palette: Palette; x?: number; y?: number }) {
  return (
    <>
      {toLayers(grid, palette, x, y).map((l) => (
        <path key={l.fill} fill={l.fill} d={l.d} />
      ))}
    </>
  );
}

/**
 * A grid as an <svg>. Give `scale` (screen px per pixel) or `size` (width in
 * px). Whole-number scales stay crisp on every screen.
 */
export const Sprite = memo(function Sprite({
  grid,
  palette,
  scale,
  size,
  title,
  className = "",
  style,
  flip,
}: {
  grid: Grid;
  palette: Palette;
  scale?: number;
  size?: number;
  /** Read aloud. Left out, the drawing is decoration. */
  title?: string;
  className?: string;
  style?: CSSProperties;
  /** Mirror left to right. */
  flip?: boolean;
}) {
  const w = gridWidth(grid);
  const h = grid.length;
  const width = size ?? w * (scale ?? 1);
  const height = (width / w) * h;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={width}
      height={height}
      className={`pixelated ${className}`}
      style={{ ...style, ...(flip ? { transform: `${style?.transform ?? ""} scaleX(-1)` } : {}) }}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      shapeRendering="crispEdges"
    >
      <SpritePaths grid={grid} palette={palette} />
    </svg>
  );
});

/* ---------- building grids in code ---------- */

/** A blank w×h canvas of characters to stamp onto. */
export function blank(w: number, h: number, fill = "."): string[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
}

/** Copy a grid onto a canvas at (x, y). See-through pixels leave what is under them. */
export function stamp(canvas: string[][], grid: Grid, x: number, y: number, map?: Readonly<Record<string, string>>) {
  grid.forEach((row, dy) => {
    const line = canvas[y + dy];
    if (!line) return;
    for (let dx = 0; dx < row.length; dx += 1) {
      const ch = row[dx]!;
      if (CLEAR.has(ch) || x + dx < 0 || x + dx >= line.length) continue;
      line[x + dx] = map?.[ch] ?? ch;
    }
  });
}

export const toGrid = (canvas: string[][]): string[] => canvas.map((r) => r.join(""));

/** Mirror a grid left to right. */
export const mirror = (grid: Grid): string[] => grid.map((r) => [...r].reverse().join(""));

/** Swap characters: recolour one part of a drawing. */
export const swap = (grid: Grid, map: Readonly<Record<string, string>>): string[] => grid.map((r) => [...r].map((c) => map[c] ?? c).join(""));
