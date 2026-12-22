/*
 * Straight-sided shapes for the printer drawings, with sides that bow a hair,
 * like a marker run along a ruler. The same numbers always give the same line.
 */

const bow = (seed: number) => Math.sin(seed * 12.9898) * 1.3;
const n = (v: number) => Math.round(v * 10) / 10;

type Point = [number, number];

/** A closed shape through these corners. */
export function shape(...corners: Point[]) {
  const sides = corners.map(([x, y], i) => {
    const [nx, ny] = corners[(i + 1) % corners.length]!;
    return `Q${n((x + nx) / 2 + bow(y + ny))} ${n((y + ny) / 2 + bow(x + nx))} ${n(nx)} ${n(ny)}`;
  });
  return `M${corners[0]!.join(" ")}${sides.join("")}Z`;
}

/** A box with cut corners, which the line's own round joins soften. */
export function box(x: number, y: number, w: number, h: number, r = 4) {
  const [x1, y1] = [x + w, y + h];
  return shape([x + r, y], [x1 - r, y], [x1, y + r], [x1, y1 - r], [x1 - r, y1], [x + r, y1], [x, y1 - r], [x, y + r]);
}

/** One line from a to b. */
export function line([ax, ay]: Point, [bx, by]: Point) {
  return `M${n(ax)} ${n(ay)}Q${n((ax + bx) / 2 + bow(ay + by))} ${n((ay + by) / 2 + bow(ax + bx))} ${n(bx)} ${n(by)}`;
}
