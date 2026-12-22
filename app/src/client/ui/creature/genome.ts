import type { Grid, Palette } from "../pixel/sprite";

import { BODIES, BODY_NAMES, type BodyDef, type BodyName, type Pt } from "./bodies";

/*
 * Every person's creature, grown from a seed (their UID or code). The same
 * seed always gives the same creature: body, colours, belly, pattern, eyes,
 * a maker accessory and a name.
 */

export const POSES = ["idle", "walk", "sleep", "hop", "cheer", "sad"] as const;
export type Pose = (typeof POSES)[number];

export const FRAME_NAMES = ["idle0", "idle1", "blink", "walk0", "walk1", "walk2", "walk3", "sleep0", "sleep1", "hop", "cheer", "sad"] as const;
export type FrameName = (typeof FRAME_NAMES)[number];

export const ACCESSORIES = ["none", "goggles", "antenna", "leaf", "hardhat", "scarf", "bow"] as const;
export type Accessory = (typeof ACCESSORIES)[number];
export const EYE_STYLES = ["round", "tall", "sparkly"] as const;
export type EyeStyle = (typeof EYE_STYLES)[number];
export const PATTERNS = ["none", "spots", "stripes"] as const;
export type Pattern = (typeof PATTERNS)[number];

type Hue = { name: string; b: string; B: string; h: string; p: string; w: string; W: string; a: string; A: string; o: string };

/** Bright enough to read on white cards and on the dark sidebar. */
export const HUES: readonly Hue[] = [
  { name: "coral", b: "#ff8a6b", B: "#e2604a", h: "#ffb8a1", p: "#e9705a", w: "#ffe6da", W: "#f5cdbd", a: "#ffd23f", A: "#d9a200", o: "#4a1d22" },
  { name: "mint", b: "#5fd3a8", B: "#34a77f", h: "#a3eecf", p: "#3fb58b", w: "#e5fbf0", W: "#c3ead8", a: "#ff8fb1", A: "#dc6189", o: "#123c30" },
  { name: "sky", b: "#6fb6ff", B: "#468ae0", h: "#aed6ff", p: "#4f95ea", w: "#e8f4ff", W: "#c9def5", a: "#ffcf4a", A: "#d9a51a", o: "#172a55" },
  { name: "lilac", b: "#b89cff", B: "#8f6fe6", h: "#dccdff", p: "#9b7ff0", w: "#f4efff", W: "#ddd2f7", a: "#ffb347", A: "#dc8a1d", o: "#2c1d5c" },
  { name: "sunny", b: "#ffd54a", B: "#e3a91c", h: "#fff0a8", p: "#f0bb2a", w: "#fffbe6", W: "#f5e9b5", a: "#ff7a52", A: "#d4522c", o: "#4a3300" },
  { name: "bubblegum", b: "#ff9ccf", B: "#e06fab", h: "#ffcce7", p: "#ec82bd", w: "#fff1f8", W: "#f7d3e6", a: "#7fd6ff", A: "#4caee0", o: "#4a1535" },
  { name: "leaf", b: "#9ad85a", B: "#6cb236", h: "#cbf193", p: "#7cc244", w: "#f3fde5", W: "#d9efbf", a: "#ff9f43", A: "#dc7a1a", o: "#203c10" },
  { name: "tangerine", b: "#ffa64d", B: "#e57d22", h: "#ffd09a", p: "#f08d33", w: "#fff2e2", W: "#f6d9b7", a: "#5ecfc0", A: "#33a596", o: "#482405" },
  { name: "teal", b: "#3cc6c9", B: "#22989c", h: "#8ae5e7", p: "#2aaeb1", w: "#e2fbfb", W: "#bfe9ea", a: "#ff7f9f", A: "#dc587b", o: "#0d393b" },
  { name: "cloud", b: "#eceaf7", B: "#c4bfdd", h: "#ffffff", p: "#d3cfe9", w: "#ffffff", W: "#e4e1f2", a: "#8f7bff", A: "#6a55e0", o: "#2a2647" },
  { name: "cherry", b: "#ff6b81", B: "#df4560", h: "#ffa6b3", p: "#ea5470", w: "#ffe8ec", W: "#f6c9d1", a: "#ffe066", A: "#d9b52a", o: "#4a121e" },
  { name: "cocoa", b: "#c99d7c", B: "#a17656", h: "#e6c6ad", p: "#b08463", w: "#f8ece2", W: "#e7d3c3", a: "#8fd16a", A: "#62a740", o: "#3a2417" },
  { name: "indigo", b: "#7d8dff", B: "#5566e0", h: "#b3bcff", p: "#6575f0", w: "#eef0ff", W: "#d3d8f7", a: "#ffd23f", A: "#d9a600", o: "#1b2156" },
];

/** Colours that are the same on every creature. */
const FIXED = {
  k: "#1c1630", // eyes, mouth
  E: "#ffffff", // shine, white spots
  c: "#ff8fab", // cheeks
  r: "#e2466b", // inside the mouth
  t: "#7fd0ff", // tears
  y: "#ffd23f", // hard hat
  Y: "#d9a400",
  g: "#3a3350", // goggle strap, antenna stem
  G: "#8ee3ff", // goggle lens
  n: "#9a98b0", // robot arms and feet
  N: "#6e6c86",
  l: "#6fcf5a", // leaf
  L: "#3f9e3a",
  v: "#ff5c8a", // bow
  V: "#d63a69",
} as const;

export type Genome = {
  seed: string;
  body: BodyName;
  hue: number;
  belly: boolean;
  pattern: Pattern;
  eyes: EyeStyle;
  accessory: Accessory;
  /** A short made-up name, for fun labels. */
  name: string;
  /** Moves spots around between creatures with the same pattern. */
  spots: number;
};

/* ---------- seeded randomness ---------- */

/** cyrb53: a small, well-spread string hash. */
function hash(text: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** mulberry32 */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ONSETS = ["b", "p", "m", "n", "t", "k", "l", "z", "f", "d", "g", "r", "s", "w", "y", "ch", "sh"];
const VOWELS = ["a", "e", "i", "o", "u", "oo", "ee", "ai"];
const ENDS = ["", "", "", "n", "x", "p", "m", "k"];

function nameFrom(rand: () => number): string {
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!;
  const word = pick(ONSETS) + pick(VOWELS) + pick(ONSETS.slice(0, 13)) + pick(VOWELS.slice(0, 5)) + pick(ENDS);
  return word.charAt(0).toUpperCase() + word.slice(1);
}

const genomes = new Map<string, Genome>();

export function genomeOf(seed: string): Genome {
  const hit = genomes.get(seed);
  if (hit) return hit;
  const rand = random(hash(seed));
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!;
  const body = pick(BODY_NAMES);
  const genome: Genome = {
    seed,
    body,
    hue: Math.floor(rand() * HUES.length),
    belly: BODIES[body].belly ? rand() < 0.65 : false,
    pattern: body === "mushroom" || rand() < 0.45 ? "none" : rand() < 0.55 ? "spots" : "stripes",
    eyes: rand() < 0.5 ? "round" : rand() < 0.5 ? "tall" : "sparkly",
    accessory: rand() < 0.3 ? "none" : pick(ACCESSORIES.slice(1).filter((a) => a !== "scarf" || BODIES[body].scarf !== false)),
    name: nameFrom(rand),
    spots: Math.floor(rand() * 1_000_000),
  };
  if (genomes.size > 2000) genomes.clear();
  genomes.set(seed, genome);
  return genome;
}

export function paletteOf(genome: Pick<Genome, "hue"> & Partial<Pick<Genome, "body">>): Palette {
  const hue = HUES[genome.hue % HUES.length]!;
  // Ghosts are pale: their body takes the belly tint, with the hue as a glow.
  const ghost = genome.body === "ghost" ? { b: hue.w, B: hue.W, h: "#ffffff", p: hue.h, P: hue.h } : null;
  return {
    ...FIXED,
    o: hue.o,
    b: hue.b,
    B: hue.B,
    h: hue.h,
    p: hue.B,
    P: hue.h,
    w: hue.w,
    W: hue.W,
    a: hue.a,
    A: hue.A,
    // Accent that is never shaded: small fins, gills, bolts and lights.
    q: hue.a,
    s: hue.a,
    S: hue.A,
    // The mushroom's stem is always creamy.
    u: "#fff4e3",
    U: "#ead6bb",
    ...ghost,
  };
}

/* ---------- drawing ---------- */

type Canvas = string[][];

const SIZE = 24;
const clone = (grid: readonly string[]): Canvas => grid.map((r) => [...r.padEnd(SIZE, ".")]);
const at = (c: Canvas, x: number, y: number) => c[y]?.[x] ?? ".";
const put = (c: Canvas, x: number, y: number, ch: string) => {
  if (y >= 0 && y < c.length && x >= 0 && x < SIZE) c[y]![x] = ch;
};
/** Draw rows of text at (x, y); "." leaves what is under it. */
function draw(c: Canvas, x: number, y: number, rows: readonly string[]) {
  rows.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== "." && put(c, x + dx, y + dy, ch)));
}
const OUTSIDE = new Set([".", "o"]);

/** Shade the bottom-right edge, light the top-left. */
function shade(c: Canvas, skin: string) {
  const dark: Record<string, string> = { b: "B", a: "A", u: "U", w: "W", p: "B" };
  const light: Record<string, string> = { b: "h" };
  const src = c.map((r) => [...r]);
  // Find the body's middle to keep highlights on the upper-left.
  let minY = SIZE;
  let maxY = 0;
  let minX = SIZE;
  let maxX = 0;
  src.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (!skin.includes(ch)) return;
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
    }),
  );
  const midX = (minX + maxX) / 2;
  const midY = minY + (maxY - minY) * 0.45;
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const ch = src[y]![x]!;
      if (!(ch in dark)) continue;
      const right = OUTSIDE.has(at(src, x + 1, y));
      const below = OUTSIDE.has(at(src, x, y + 1));
      const below2 = OUTSIDE.has(at(src, x, y + 2)) && OUTSIDE.has(at(src, x + 1, y + 1));
      if (right || below || (below2 && ch !== "p")) {
        put(c, x, y, dark[ch]!);
        continue;
      }
      const left = OUTSIDE.has(at(src, x - 1, y));
      const above = OUTSIDE.has(at(src, x, y - 1));
      if (ch in light && ((left && y < midY) || (above && x < midX))) put(c, x, y, light[ch]!);
    }
  }
  // A soft shine spot on the upper left of the body.
  if (skin.includes("b")) {
    const sx = Math.round(minX + (maxX - minX) * 0.2);
    const sy = Math.round(minY + (maxY - minY) * 0.18);
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      if (src[sy + dy]?.[sx + dx] === "b" && c[sy + dy]![sx + dx] === "b") put(c, sx + dx, sy + dy, "h");
    }
  }
}

function inBox(x: number, y: number, box: readonly [number, number, number, number]) {
  return x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3];
}

function applyBelly(c: Canvas, def: BodyDef) {
  const belly = def.belly;
  if (!belly) return;
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (c[y]![x] !== "b") continue;
      const dx = (x - belly.cx) / belly.rx;
      const dy = (y - belly.cy) / belly.ry;
      if (dx * dx + dy * dy <= 1) put(c, x, y, "w");
    }
  }
}

function applyPattern(c: Canvas, def: BodyDef, genome: Genome) {
  if (genome.pattern === "none") return;
  const isBody = (x: number, y: number) => c[y]?.[x] === "b" && !inBox(x, y, def.face);
  if (genome.pattern === "stripes") {
    // Three short stripes across the top of the head, like a tabby.
    let top = SIZE;
    for (let y = 0; y < SIZE && top === SIZE; y += 1) if (c[y]![11] === "b") top = y;
    for (const x of [9, 11, 12, 14]) {
      const len = x === 11 || x === 12 ? 3 : 2;
      for (let dy = 0; dy < len; dy += 1) if (isBody(x, top + dy)) put(c, x, top + dy, "p");
    }
    // And bands down the sides.
    for (let y = def.face[3] + 1; y < SIZE; y += 2) {
      for (let x = 0; x < SIZE; x += 1) {
        if (!isBody(x, y)) continue;
        if (at(c, x - 1, y) === "o" || at(c, x - 2, y) === "o") put(c, x, y, "p");
        if (at(c, x + 1, y) === "o" || at(c, x + 2, y) === "o") put(c, x, y, "p");
      }
    }
    return;
  }
  // Spots: a few 2×2 and 1×1 dots, placed by the genome, kept off the face.
  const rand = random(genome.spots);
  const cells: Array<[number, number]> = [];
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) if (isBody(x, y) && isBody(x + 1, y + 1) && isBody(x + 1, y) && isBody(x, y + 1)) cells.push([x, y]);
  let placed = 0;
  for (let tries = 0; tries < 80 && placed < 4 && cells.length; tries += 1) {
    const [x, y] = cells[Math.floor(rand() * cells.length)]!;
    const big = placed < 3;
    const area: Array<[number, number]> = big
      ? [
          [x, y],
          [x + 1, y],
          [x, y + 1],
          [x + 1, y + 1],
        ]
      : [[x, y]];
    // Keep spots apart.
    if (area.some(([ax, ay]) => [-2, -1, 0, 1, 2].some((d) => at(c, ax + d, ay) === "P" || at(c, ax, ay + d) === "P"))) continue;
    if (!area.every(([ax, ay]) => isBody(ax, ay))) continue;
    area.forEach(([ax, ay]) => put(c, ax, ay, "P"));
    placed += 1;
  }
}

/** Remove (squash) or double (stretch) a row, returning the new canvas. */
function bend(c: Canvas, row: number, by: -1 | 1): Canvas {
  if (by === -1) {
    // Squash: drop the row, everything above slides down one.
    const out = [Array.from({ length: SIZE }, () => "."), ...c.slice(0, row), ...c.slice(row + 1)];
    return out;
  }
  // Stretch: double the row, everything above rises one.
  return [...c.slice(1, row + 1), [...c[row]!], ...c.slice(row + 1)];
}

/** How far a point at row y moves when rows are bent. */
function moved(y: number, bends: ReadonlyArray<readonly [number, -1 | 1]>) {
  let dy = 0;
  for (const [row, by] of bends) {
    if (by === -1 && y < row) dy += 1;
    if (by === 1 && y <= row) dy -= 1;
  }
  return dy;
}

/* Eyes: 2 wide. Each style, then the faces that replace them. */
const EYES: Record<EyeStyle, readonly string[]> = {
  round: ["Ek", "kk"],
  tall: ["Ek", "kk", "kk"],
  sparkly: ["Ek", "kE"],
};
const CLOSED = ["..", "kk"];

/** Mouths, centred on the gap between columns 11 and 12: [x offset from 12, rows]. */
const MOUTHS: Record<BodyDef["mouth"], readonly [number, readonly string[]]> = {
  dot: [-1, ["kk"]],
  smile: [-2, ["k..k", ".kk."]],
  cat: [-2, ["k..k", ".kk."]],
  wide: [-3, ["k....k", ".kkkk."]],
  beak: [-1, ["aa", "AA"]],
  grille: [-2, ["kkkk"]],
  fang: [-2, ["kkkk", ".E.."]],
};
const OPEN_MOUTH: readonly [number, readonly string[]] = [-2, ["kkkk", "krrk", ".kk."]];
const OPEN_BEAK: readonly [number, readonly string[]] = [-2, [".aa.", "arra", ".AA."]];
const SAD_MOUTH: readonly [number, readonly string[]] = [-2, [".kk.", "k..k"]];

/*
 * Arms, drawn for the left side and mirrored for the right. Column 1 lands on
 * the body's edge: a small mitten resting against the side, or raised.
 */
const ARM_DOWN = [".oo.", "obBo", "obBo", ".oo."];
const ARM_UP = ["oo..", "obo.", "obBo", ".obo", "..o."];

/* Feet: 4 wide. */
const FOOT = ["oFFo", "oooo"];

function stampArm(c: Canvas, y: number, up: boolean, char: string) {
  const shadeOf: Record<string, string> = { n: "N", a: "A", u: "U", b: "B" };
  const shape = (up ? ARM_UP : ARM_DOWN).map((r) => r.replaceAll("b", char).replaceAll("B", shadeOf[char] ?? "B"));
  const row = c[y];
  if (!row) return;
  const left = row.findIndex((ch) => ch !== ".");
  const right = SIZE - 1 - [...row].reverse().findIndex((ch) => ch !== ".");
  if (left < 0) return;
  const top = up ? y - 3 : y - 1;
  const width = shape[0]!.length;
  draw(c, left - 1 - (up ? 1 : 0), top, shape);
  draw(
    c,
    right - width + 2 + (up ? 1 : 0),
    top,
    shape.map((r) => [...r].reverse().join("")),
  );
}

function stampFoot(c: Canvas, x: number, lifted: boolean, char: string) {
  const shape = FOOT.map((r) => r.replaceAll("F", char));
  draw(c, x, lifted ? SIZE - 3 : SIZE - 2, shape);
}

/** Pixels of the head's top edge: the first outline in a column. */
function topAt(c: Canvas, x: number) {
  for (let y = 0; y < SIZE; y += 1) if (c[y]![x] !== ".") return y;
  return SIZE;
}

function stampAccessory(c: Canvas, def: BodyDef, genome: Genome, face: { eyeY: number; eyeX: [number, number]; hatDy: number; neckDy: number }) {
  const [cx, hatY] = def.hat;
  const top = hatY + face.hatDy;
  const onTop = genome.accessory === "hardhat" || genome.accessory === "antenna" || genome.accessory === "leaf";
  // A curl or tuft makes way for whatever sits on the head.
  if (onTop && def.crest) {
    const [x0, y0, x1, y1] = def.crest;
    for (let y = y0 + face.hatDy; y <= y1 + face.hatDy; y += 1) for (let x = x0; x <= x1; x += 1) put(c, x, y, ".");
    // Close the head's top edge again.
    for (let x = x0; x <= x1; x += 1) if (c[top]?.[x] && c[top]![x] !== ".") put(c, x, top, "o");
  }
  switch (genome.accessory) {
    case "hardhat":
      draw(c, cx - 6, top - 4, ["....oooo....", "..ooyEyyoo..", ".oyyyyyyyYo.", "oYYYYYYYYYYo", "oooooooooooo"]);
      break;
    case "goggles": {
      const y = face.eyeY - 3;
      // A strap across the forehead, with the lenses pushed up on it.
      for (let x = 0; x < SIZE; x += 1) if ("bBhpPwWq".includes(c[y]?.[x] ?? ".")) put(c, x, y, "g");
      for (const ex of face.eyeX) draw(c, ex - 1, y - 1, ["oooo", "oGEo", "oGGo", "oooo"]);
      break;
    }
    case "antenna":
      draw(c, cx - 2, top - 4, [".oo.", "oaEo", "oaAo", ".oo.", "..g."]);
      break;
    case "leaf":
      draw(c, cx - 4, top - 4, [".oo..oo.", "olLooLlo", ".oolloo.", "...oo..."]);
      break;
    case "bow":
      draw(c, cx + 2, top - 2, ["oo.oo", "ovovo", "oVoVo", "oo.oo"]);
      break;
    case "scarf": {
      const y = def.neck + face.neckDy;
      for (const row of [y, y + 1]) {
        const line = c[row];
        if (!line) continue;
        const left = line.findIndex((ch) => ch !== ".");
        const right = SIZE - 1 - [...line].reverse().findIndex((ch) => ch !== ".");
        if (left < 0) continue;
        for (let x = left + 1; x < right; x += 1) put(c, x, row, row === y ? "s" : "S");
      }
      // The knot and the loose end, hanging in front on the left.
      const knot = def.eyes[0][0] - 1;
      draw(c, knot, y, ["osso", "oSSo", ".oso", ".oSo", ".oo."]);
      break;
    }
    case "none":
      break;
  }
}

function compose(genome: Genome, frame: FrameName): string[] {
  const def = BODIES[genome.body];
  const skin = def.skin ?? "b";
  let c = clone(def.grid);
  applyBelly(c, def);
  applyPattern(c, def, genome);
  shade(c, skin + "aw");

  // Ghost hems swap while it moves.
  if (def.hems) {
    const hem = def.hems[frame === "walk1" || frame === "walk3" || frame === "sleep1" ? 1 : 0]!;
    const base = SIZE - hem.length;
    hem.forEach((row, i) => (c[base + i] = [...row]));
    shade(c, "b");
  }

  // Bending: squash to breathe and land, stretch to hop.
  const [s1, s2] = def.squash;
  const bends: Array<readonly [number, -1 | 1]> = [];
  if (frame === "idle1" || frame === "walk1" || frame === "walk3" || frame === "sleep0") bends.push([s2, -1]);
  if (frame === "sleep1") bends.push([s2, -1], [s1, -1]);
  if (frame === "hop" || frame === "cheer") bends.push([s1, 1]);
  for (const [row, by] of bends) c = bend(c, row, by);

  // Feet, arms.
  if (def.feet) {
    const foot = def.footChar ?? "B";
    const lift = (side: 0 | 1) => frame === "hop" || (frame === "walk0" && side === 0) || (frame === "walk2" && side === 1);
    stampFoot(c, def.feet[0], lift(0), foot);
    stampFoot(c, def.feet[1], lift(1), foot);
  }
  if (def.armY != null) {
    const y = def.armY + moved(def.armY, bends);
    stampArm(c, y, frame === "cheer" || frame === "hop", def.armChar ?? "b");
  }

  // The face. Walking looks where it is going (to the right; flip for left).
  const look = frame.startsWith("walk") ? 1 : 0;
  const eyeY = def.eyes[0][1] + moved(def.eyes[0][1], bends);
  const eyeX: [number, number] = [def.eyes[0][0] + look, def.eyes[1][0] + look];
  const closed = frame === "blink" || frame === "sleep0" || frame === "sleep1";
  const happy = frame === "cheer" || frame === "hop";
  const sad = frame === "sad";
  const eyes = EYES[genome.eyes];
  const tall = eyes.length > 2 ? 1 : 0;
  eyeX.forEach((x, side) => {
    if (closed) return draw(c, x, eyeY, CLOSED);
    if (happy) return draw(c, x - (side === 0 ? 1 : 0), eyeY, [".k.", "k.k"]);
    if (sad) {
      // T_T: a lid, and a tear running down from the inner corner.
      draw(c, x, eyeY, ["kk"]);
      put(c, side === 0 ? x + 1 : x, eyeY + 1, "t");
      put(c, side === 0 ? x + 1 : x, eyeY + 2, "t");
      return;
    }
    draw(c, x, eyeY - tall, eyes);
  });
  const mouthY = def.mouthY + moved(def.mouthY, bends);
  if (def.mouth === "beak") {
    const [mx, rows] = happy ? OPEN_BEAK : MOUTHS.beak;
    draw(c, 12 + mx + look, mouthY, rows);
  } else {
    const [mx, rows] = happy ? OPEN_MOUTH : sad ? SAD_MOUTH : MOUTHS[def.mouth];
    draw(c, 12 + mx + look, mouthY + (sad ? 1 : 0), rows);
  }
  if (!sad) {
    for (const [x, y] of def.cheeks as readonly Pt[]) draw(c, x + look, y + moved(y, bends), ["cc"]);
  }

  stampAccessory(c, def, genome, { eyeY, eyeX, hatDy: moved(def.hat[1], bends), neckDy: moved(def.neck, bends) });
  return c.map((r) => r.join(""));
}

const frames = new Map<string, Record<FrameName, Grid>>();

/** Every frame of a creature, cached. */
export function framesOf(genome: Genome): Record<FrameName, Grid> {
  const key = JSON.stringify(genome);
  const hit = frames.get(key);
  if (hit) return hit;
  const out = {} as Record<FrameName, Grid>;
  for (const f of FRAME_NAMES) out[f] = compose(genome, f);
  if (frames.size > 500) frames.clear();
  frames.set(key, out);
  return out;
}

/** A genome with one body swapped, for the kit page. */
export const withBody = (genome: Genome, body: BodyName): Genome => ({ ...genome, body, belly: BODIES[body].belly ? genome.belly : false });
