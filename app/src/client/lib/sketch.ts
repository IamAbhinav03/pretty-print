/**
 * Hand-drawn lines. Every outline on the site is a clean shape sampled into
 * points, nudged by smooth noise, and joined with curves, so it looks drawn
 * with a marker. The same seed always draws the same line.
 */

export type Point = [number, number];

/** A small seeded random generator (mulberry32). */
export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A steady seed from any text, so a card keeps its own wobble. */
export function seedOf(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const n = (v: number) => Math.round(v * 10) / 10;

const apart = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Points to a smooth path. */
export function smooth(points: Point[], closed = false): string {
  if (points.length < 2) return "";
  const at = (i: number): Point =>
    closed ? points[(i + points.length) % points.length]! : points[Math.max(0, Math.min(points.length - 1, i))]!;
  /** Which way the line is heading at a point. */
  const heading = (i: number): Point => {
    const [a, b, c] = [at(i - 1), at(i), at(i + 1)];
    const into = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const out = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
    // The nearer neighbour has the bigger say.
    const x = ((b[0] - a[0]) / into) * out + ((c[0] - b[0]) / out) * into;
    const y = ((b[1] - a[1]) / into) * out + ((c[1] - b[1]) / out) * into;
    const length = Math.hypot(x, y) || 1;
    return [x / length, y / length];
  };
  let d = `M${n(points[0]![0])} ${n(points[0]![1])}`;
  const last = closed ? points.length : points.length - 1;
  for (let i = 0; i < last; i += 1) {
    const [p1, p2] = [at(i), at(i + 1)];
    const [h1, h2] = [heading(i), heading(i + 1)];
    const length = apart(p1, p2);
    // A long side next to a tight corner must not swing out: the corner decides.
    const before = Math.min(length, apart(at(i - 1), p1) * 2 || length) / 3;
    const after = Math.min(length, apart(p2, at(i + 2)) * 2 || length) / 3;
    d += `C${n(p1[0] + h1[0] * before)} ${n(p1[1] + h1[1] * before)} ${n(p2[0] - h2[0] * after)} ${n(p2[1] - h2[1] * after)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return closed ? `${d}Z` : d;
}

/**
 * A box somebody cut out by hand, clockwise from the top left: two corners
 * nearly sharp, the sides bowing gently into the other two. `radius` is the
 * size of the tight corners. Every seed leans a different way.
 */
export function boxPoints(w: number, h: number, radius: number, rand: () => number): Point[] {
  const long = () => 190 + rand() * 80;
  const short = () => radius * (0.8 + rand() * 0.5);
  // Each corner as [across, down]; long one way, short the other.
  let corners: Point[] = [
    [long(), short()],
    [short(), long()],
    [long(), short()],
    [short(), long()],
  ];
  if (rand() > 0.5) corners = corners.map(([x, y]) => [y, x]);
  const [tl, tr, br, bl] = corners as [Point, Point, Point, Point];
  // The same rule as CSS: shrink all of them together until the sides have room.
  const k = Math.min(1, w / (tl[0] + tr[0]), w / (bl[0] + br[0]), h / (tl[1] + bl[1]), h / (tr[1] + br[1]));
  const out: Point[] = [];
  const corner = (cx: number, cy: number, [rx, ry]: Point, from: number) => {
    const steps = Math.max(rx, ry) * k < 12 ? [0, 1] : [0, 0.3, 0.6, 0.85, 1];
    for (const t of steps) {
      const a = from + (Math.PI / 2) * t;
      out.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
  };
  corner(tl[0] * k, tl[1] * k, tl, Math.PI);
  corner(w - tr[0] * k, tr[1] * k, tr, -Math.PI / 2);
  corner(w - br[0] * k, h - br[1] * k, br, 0);
  corner(bl[0] * k, h - bl[1] * k, bl, Math.PI / 2);
  // Two points on top of each other would kink the curve.
  return out.filter(([x, y], i) => {
    const [px, py] = out[(i + out.length - 1) % out.length]!;
    return Math.hypot(x - px, y - py) > 1.5;
  });
}

/** Fully round ends: for the switch and progress bars. */
export function pillPoints(w: number, h: number): Point[] {
  const r = Math.min(w, h) / 2;
  const end = (cx: number, from: number): Point[] => [0, 0.25, 0.5, 0.75, 1].map((t) => [cx + Math.cos(from + Math.PI * t) * r, h / 2 + Math.sin(from + Math.PI * t) * r]);
  return [...end(w - r, -Math.PI / 2), ...end(r, Math.PI / 2)];
}

/** An ellipse, or a soft blob when `lump` is above zero. */
export function blobPoints(w: number, h: number, lump: number, rand: () => number): Point[] {
  const count = Math.max(8, Math.min(16, Math.round((w + h) / 24)));
  const phase = rand() * Math.PI * 2;
  return Array.from({ length: count }, (_, i): Point => {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    const k = 1 + lump * (Math.sin(a * 3 + phase) * 0.6 + (rand() - 0.5) * 0.8);
    return [w / 2 + (Math.cos(a) * w * k) / 2, h / 2 + (Math.sin(a) * h * k) / 2];
  });
}

/** Nudge every point a little. */
export function wobble(points: Point[], amount: number, rand: () => number): Point[] {
  return points.map(([x, y]) => [x + (rand() - 0.5) * 2 * amount, y + (rand() - 0.5) * 2 * amount]);
}

export type Shape = "box" | "pill" | "circle";

export function shapePoints(shape: Shape, w: number, h: number, radius: number, rand: () => number): Point[] {
  if (shape === "box") return boxPoints(w, h, radius, rand);
  if (shape === "pill") return pillPoints(w, h);
  return blobPoints(w, h, 0.012, rand);
}

/** A hand-drawn line from left to right. */
export function strokeLine(w: number, amount: number, rand: () => number): string {
  const steps = Math.max(3, Math.min(9, Math.round(w / 45)));
  return smooth(wobble(Array.from({ length: steps + 1 }, (_, i): Point => [(w * i) / steps, 0]), amount, rand));
}
