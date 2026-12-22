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

/**
 * Points to a smooth path. Each curve's handles are as long as a third of its
 * own piece, so a tight corner next to a long side stays round and does not
 * bulge.
 */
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
    const reach = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3;
    d += `C${n(p1[0] + h1[0] * reach)} ${n(p1[1] + h1[1] * reach)} ${n(p2[0] - h2[0] * reach)} ${n(p2[1] - h2[1] * reach)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return closed ? `${d}Z` : d;
}

/** The outline of a box with uneven round corners, clockwise from the top left. */
export function boxPoints(w: number, h: number, radius: number, rand: () => number): Point[] {
  const most = Math.min(w, h) / 2;
  const r = [0, 1, 2, 3].map(() => Math.min(most, radius * (0.75 + rand() * 0.5)));
  const [tl, tr, br, bl] = r as [number, number, number, number];
  const out: Point[] = [];
  const side = (x0: number, y0: number, x1: number, y1: number) => {
    const length = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.min(7, Math.round(length / 70)));
    for (let i = 0; i <= steps; i += 1) out.push([x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]);
  };
  const corner = (cx: number, cy: number, cr: number, from: number) => {
    if (cr < 4) return;
    for (const t of [0.33, 0.67]) {
      const a = from + (Math.PI / 2) * t;
      out.push([cx + Math.cos(a) * cr, cy + Math.sin(a) * cr]);
    }
  };
  side(tl, 0, w - tr, 0);
  corner(w - tr, tr, tr, -Math.PI / 2);
  side(w, tr, w, h - br);
  corner(w - br, h - br, br, 0);
  side(w - br, h, bl, h);
  corner(bl, h - bl, bl, Math.PI / 2);
  side(0, h - bl, 0, tl);
  corner(tl, tl, tl, Math.PI);
  return out;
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

/** A bottle-cap sticker: an ellipse with scallops. */
export function scallopPoints(w: number, h: number, rand: () => number): Point[] {
  const bumps = Math.max(9, Math.round((w + h) / 17));
  return Array.from({ length: bumps * 2 }, (_, i): Point => {
    const a = (i / (bumps * 2)) * Math.PI * 2;
    const out = i % 2 ? 1 : 1 - Math.min(0.12, 5 / Math.min(w, h)) - rand() * 0.015;
    return [w / 2 + (Math.cos(a) * w * out) / 2, h / 2 + (Math.sin(a) * h * out) / 2];
  });
}

/** Nudge every point a little. */
export function wobble(points: Point[], amount: number, rand: () => number): Point[] {
  return points.map(([x, y]) => [x + (rand() - 0.5) * 2 * amount, y + (rand() - 0.5) * 2 * amount]);
}

/** One pass of the marker round a closed shape: it runs a little past where it began. */
export function markerLoop(points: Point[], amount: number, rand: () => number): string {
  const start = Math.floor(rand() * points.length);
  const turned = [...points.slice(start), ...points.slice(0, start)];
  const drawn = wobble([...turned, turned[0]!, turned[1]!], amount, rand);
  // Stop partway along the overlap, so the ends cross instead of meeting.
  const a = drawn[drawn.length - 2]!;
  const b = drawn[drawn.length - 1]!;
  const reach = Math.min(1, 16 / Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1])));
  drawn[drawn.length - 1] = [a[0] + (b[0] - a[0]) * reach, a[1] + (b[1] - a[1]) * reach];
  return smooth(drawn);
}

export type Shape = "box" | "pill" | "circle" | "blob" | "sticker";

export function shapePoints(shape: Shape, w: number, h: number, radius: number, rand: () => number): Point[] {
  switch (shape) {
    case "box":
      return boxPoints(w, h, radius, rand);
    case "pill":
      return boxPoints(w, h, Math.min(w, h) / 1.6, rand);
    case "circle":
      return blobPoints(w, h, 0.012, rand);
    case "blob":
      return blobPoints(w, h, 0.07, rand);
    case "sticker":
      return scallopPoints(w, h, rand);
  }
}

/** The streaks a marker leaves: slightly slanted passes across a filled area. */
export function streaks(w: number, h: number, rand: () => number): string {
  const gap = Math.max(11, Math.min(20, h / 4));
  let d = "";
  for (let y = gap * (0.4 + rand() * 0.6); y < h; y += gap * (1.3 + rand() * 0.9)) {
    const from = rand() * w * 0.25;
    const to = w * (0.62 + rand() * 0.42);
    d += `M${n(from)} ${n(y + (rand() - 0.5) * 3)}L${n(to)} ${n(y - 2 - rand() * 4)}`;
  }
  return d;
}

/** A hand-drawn line from left to right. */
export function strokeLine(w: number, amount: number, rand: () => number): string {
  const steps = Math.max(3, Math.min(9, Math.round(w / 45)));
  return smooth(wobble(Array.from({ length: steps + 1 }, (_, i): Point => [(w * i) / steps, 0]), amount, rand));
}
