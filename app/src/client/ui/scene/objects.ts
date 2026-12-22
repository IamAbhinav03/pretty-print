import { blank, stamp, toGrid, type Grid, type Palette } from "../pixel/sprite";

/*
 * The makerspace, in pixels. Every object is a grid drawn in one shared set
 * of characters, so a scene can be recoloured in one go: full colour for spot
 * drawings, faint tints for page backgrounds (see TONES in scenes.ts).
 *
 *   o outline     d dark frame   m mid grey    s shade       f light fill
 *   h highlight   g glass        G glass shine
 *   a orange      p light orange b blue        B light blue  y amber
 *   v violet      n green        N dark green  l glow (a lit nozzle, a lamp)
 *   w wood        u light wood   x dark wood   k cardboard   K dark cardboard
 *   t terracotta  c filament (swap it for any colour)
 */

export const FULL: Palette = {
  o: "#17172b",
  d: "#4a4966",
  m: "#8a89a3",
  s: "#c4c1d6",
  f: "#e9e7f2",
  h: "#ffffff",
  g: "#d3e3f6",
  G: "#f1f7ff",
  a: "#f2552c",
  p: "#ff9270",
  b: "#3b5bdb",
  B: "#8ea2f2",
  y: "#f2a516",
  v: "#7c5cff",
  n: "#23a26d",
  N: "#16764e",
  l: "#ffd23f",
  w: "#c98b5a",
  u: "#e3ad7d",
  x: "#8f5a36",
  k: "#dcb47f",
  K: "#b48a55",
  t: "#d9774a",
  c: "#f2552c",
};

/* ---------- a tiny drawing kit ---------- */

export class Pix {
  readonly c: string[][];
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.c = blank(w, h);
  }
  dot(x: number, y: number, ch: string) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.c[y]![x] = ch;
    return this;
  }
  /** A horizontal line. */
  hl(x: number, y: number, len: number, ch: string) {
    for (let i = 0; i < len; i += 1) this.dot(x + i, y, ch);
    return this;
  }
  /** A vertical line. */
  vl(x: number, y: number, len: number, ch: string) {
    for (let i = 0; i < len; i += 1) this.dot(x, y + i, ch);
    return this;
  }
  rect(x: number, y: number, w: number, h: number, ch: string) {
    for (let j = 0; j < h; j += 1) this.hl(x, y + j, w, ch);
    return this;
  }
  /** A 1 px outline, filled. Leave `fill` out for a hollow frame. */
  box(x: number, y: number, w: number, h: number, line: string, fill?: string) {
    if (fill) this.rect(x + 1, y + 1, w - 2, h - 2, fill);
    this.hl(x, y, w, line).hl(x, y + h - 1, w, line).vl(x, y, h, line).vl(x + w - 1, y, h, line);
    return this;
  }
  /** A box with its corner pixels knocked off. */
  soft(x: number, y: number, w: number, h: number, line: string, fill?: string) {
    this.box(x, y, w, h, line, fill);
    for (const [cx, cy] of [
      [x, y],
      [x + w - 1, y],
      [x, y + h - 1],
      [x + w - 1, y + h - 1],
    ] as const)
      this.dot(cx, cy, ".");
    return this;
  }
  put(grid: Grid, x: number, y: number, map?: Readonly<Record<string, string>>) {
    stamp(this.c, grid, x, y, map);
    return this;
  }
  grid(): string[] {
    return toGrid(this.c);
  }
}

/** A round thing, by distance from its middle. `rings` go from the outside in: [radius, char]. */
export function disc(size: number, rings: Array<[number, string]>): string[] {
  const p = new Pix(size, size);
  const mid = size / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const d = Math.hypot(x + 0.5 - mid, y + 0.5 - mid);
      let ch = ".";
      for (const [r, c] of rings) if (d <= r) ch = c;
      p.dot(x, y, ch);
    }
  }
  return p.grid();
}

/* ---------- printers ---------- */

/** An enclosed printer, front on: lid, glass door, toolhead over a print, base with a screen. 30×40. */
export function enclosedPrinter({ glow = false }: { glow?: boolean } = {}): string[] {
  const p = new Pix(30, 40);
  // Body and lid.
  p.soft(0, 0, 30, 37, "o", "f");
  p.hl(1, 1, 27, "h").vl(1, 1, 34, "h");
  p.vl(28, 1, 35, "s").hl(2, 35, 26, "s");
  p.hl(1, 4, 28, "o");
  p.hl(2, 2, 25, "f").hl(2, 3, 26, "s");
  p.dot(24, 2, "m").dot(25, 2, "m"); // lid handle
  // Glass door.
  p.box(3, 6, 24, 23, "o", "g");
  p.hl(4, 7, 22, "s"); // top of the chamber, in shadow
  // Gantry rail and toolhead.
  p.hl(4, 11, 22, "d").hl(4, 12, 22, "m");
  p.box(11, 9, 8, 7, "o", "f");
  p.hl(12, 10, 6, "h").hl(12, 14, 6, "s");
  p.dot(13, 12, "a").dot(14, 12, "a").dot(15, 12, "a").dot(16, 12, "a");
  p.hl(14, 16, 2, "o");
  p.dot(14, 17, glow ? "l" : "d").dot(15, 17, glow ? "l" : "d");
  // The print, growing on the bed.
  p.box(11, 21, 8, 5, "o", "a");
  p.hl(12, 22, 6, "p");
  p.dot(12, 24, "p").dot(14, 24, "p").dot(16, 24, "p");
  // Bed.
  p.hl(4, 26, 22, "d").hl(4, 27, 22, "m");
  // Shine on the glass.
  for (let i = 0; i < 6; i += 1) p.dot(24 - i, 19 + i, "G").dot(25 - i, 19 + i, "G");
  p.dot(25, 18, "G").dot(23, 22, "G");
  // Base: screen and button.
  p.hl(1, 30, 28, "o");
  p.box(4, 31, 8, 4, "o", "b");
  p.hl(5, 32, 3, "B");
  p.dot(23, 32, "a").dot(24, 32, "a").dot(23, 33, "a").dot(24, 33, "p");
  p.dot(19, 32, "m").dot(20, 32, "m");
  // Feet.
  p.rect(2, 37, 4, 2, "o").rect(24, 37, 4, 2, "o");
  return p.grid();
}

/** The open printer's toolhead, with the filament running into it. 7×14; sits at (13, 8) on the printer. */
export const PRINTER_HEAD = (() => {
  const p = new Pix(7, 14);
  p.vl(3, 0, 3, "b");
  p.box(0, 3, 7, 9, "o", "f");
  p.hl(1, 4, 5, "h");
  p.put([".o.", "omo", ".o."], 2, 6);
  p.hl(2, 12, 3, "o").dot(3, 13, "d");
  return p.grid();
})();
export const PRINTER_HEAD_AT = { x: 13, y: 8 } as const;

/** An open-frame printer with a spool on top and a green print. 32×38. Leave the head off to animate it. */
export function openPrinter({ head = true }: { head?: boolean } = {}): string[] {
  const p = new Pix(32, 38);
  // Uprights and top bar.
  p.box(3, 3, 4, 28, "o", "d").vl(4, 4, 26, "m");
  p.box(25, 3, 4, 28, "o", "d").vl(26, 4, 26, "m");
  p.box(3, 2, 26, 4, "o", "d").hl(4, 3, 24, "m");
  // Spool on the top bar.
  p.put(spool(true), 11, 0, { c: "b" });
  // X gantry.
  p.box(6, 14, 20, 3, "o", "s").hl(7, 15, 18, "f");
  if (head) p.put(PRINTER_HEAD, PRINTER_HEAD_AT.x, PRINTER_HEAD_AT.y);
  // Print and bed.
  p.box(13, 24, 7, 4, "o", "n");
  p.hl(14, 25, 5, "N").dot(14, 25, "n");
  p.box(7, 28, 18, 2, "o", "m");
  // Base.
  p.soft(1, 30, 30, 7, "o", "f");
  p.hl(2, 31, 28, "h");
  p.box(4, 32, 7, 3, "o", "b").dot(5, 33, "B");
  p.dot(25, 33, "a").dot(26, 33, "a");
  p.hl(2, 35, 28, "s");
  p.rect(3, 37, 3, 1, "o").rect(26, 37, 3, 1, "o");
  return p.grid();
}

/* ---------- filament ---------- */

/** A spool, face on, 13 px (or 10 px when `small`). `c` is the filament: swap it for any colour. */
export function spool(small = false): string[] {
  return small ? SPOOL_10 : SPOOL_13;
}

const SPOOL_13 = [
  "....ooooo....",
  "..oocccccoo..",
  ".ohcccccccco.",
  "ohcccccccccco",
  "occccooocccco",
  "occcoffhoccco",
  "occcofofoccco",
  "occcosffoccco",
  "occccooocccco",
  "occccccccccco",
  ".occcccccccco",
  "..oocccccoo..",
  "....ooooo....",
];

const SPOOL_10 = [
  "...oooo...",
  "..oohcoo..",
  ".ohcccccco",
  "occcooccco",
  "occofhocco",
  "occofsocco",
  "occcooccco",
  ".occcccco.",
  ".ooccccoo.",
  "...oooo...",
];

const SPOOL_COLOURS = ["a", "b", "n", "y", "v", "f"];

/** A wooden rack holding spools on two rods. 44×30. */
export function spoolRack(): string[] {
  const p = new Pix(44, 30);
  p.box(0, 0, 3, 30, "o", "w").box(41, 0, 3, 30, "o", "w");
  for (const [row, y] of [
    [0, 2],
    [1, 16],
  ] as const) {
    p.hl(3, y + 6, 38, "d");
    for (let i = 0; i < 3; i += 1) p.put(spool(), 4 + i * 12 + (row ? 1 : 0), y - 1, { c: SPOOL_COLOURS[(i + row * 3) % 6]! });
    p.hl(3, y + 12, 38, "o").hl(3, y + 13, 38, "w");
  }
  return p.grid();
}

/* ---------- furniture ---------- */

/** A workbench any width wide: thick wooden top, two legs, a shelf. Height 18. */
export function workbench(width: number): string[] {
  const p = new Pix(width, 18);
  p.box(0, 0, width, 4, "o", "w");
  p.hl(1, 1, width - 2, "u");
  p.hl(1, 2, width - 2, "w");
  p.box(2, 3, 4, 15, "o", "x").box(width - 6, 3, 4, 15, "o", "x");
  p.box(5, 11, width - 10, 3, "o", "w").hl(6, 12, width - 12, "u");
  p.vl(3, 4, 13, "w").vl(width - 5, 4, 13, "w");
  return p.grid();
}

/** A stool. 12×14. */
export function stool(): string[] {
  const p = new Pix(12, 14);
  p.soft(0, 0, 12, 3, "o", "b");
  p.hl(1, 1, 10, "B");
  p.box(2, 2, 2, 12, "o").box(8, 2, 2, 12, "o");
  p.hl(3, 8, 6, "o");
  return p.grid();
}

/** Two cardboard boxes, one on the other. 20×18. */
export function boxes(): string[] {
  const p = new Pix(20, 18);
  p.box(0, 7, 20, 11, "o", "k");
  p.hl(1, 8, 18, "K").vl(9, 8, 9, "K").vl(10, 8, 9, "K");
  p.box(13, 13, 5, 3, "o", "h");
  p.box(3, 0, 13, 8, "o", "k");
  p.hl(4, 1, 11, "K").vl(9, 1, 6, "K");
  p.hl(1, 16, 18, "K");
  return p.grid();
}

/** Shelves of parts bins, three rows. 46×42. */
export function binShelves(): string[] {
  const p = new Pix(46, 42);
  p.box(0, 0, 3, 42, "o", "d").box(43, 0, 3, 42, "o", "d");
  const colours = ["b", "a", "y", "n", "v", "b", "y", "a", "n"];
  for (let row = 0; row < 3; row += 1) {
    const y = row * 13;
    p.hl(3, y + 12, 40, "o").hl(3, y + 13, 40, "m");
    for (let i = 0; i < 3; i += 1) {
      const x = 4 + i * 13;
      const c = colours[row * 3 + i]!;
      // An open-fronted bin: the low front lip, the taller back.
      p.box(x, y + 4, 12, 8, "o", c);
      p.hl(x + 1, y + 5, 10, "h");
      p.rect(x + 1, y + 6, 10, 1, c);
      p.box(x + 3, y + 7, 6, 3, "o", "h"); // label
      p.box(x + 1, y + 2, 10, 3, "o", "s");
    }
  }
  return p.grid();
}

/** A pegboard with a wrench, pliers and a screwdriver on hooks. 40×26. */
export function pegboard(): string[] {
  const p = new Pix(40, 26);
  p.box(0, 0, 40, 26, "o", "u");
  for (let y = 3; y < 25; y += 4) for (let x = 3; x < 39; x += 4) p.dot(x, y, "w");
  p.put(WRENCH, 5, 3);
  p.put(PLIERS, 14, 3);
  p.put(SCREWDRIVER, 25, 3);
  p.put(SCREWDRIVER, 31, 3, { b: "a", B: "p" });
  return p.grid();
}

const WRENCH = [
  ".o...o.",
  "omo.omo",
  "omo.omo",
  "ommommo",
  ".ommmo.",
  "..omo..",
  "..omo..",
  "..omo..",
  "..omo..",
  "..omo..",
  "..omo..",
  "..omo..",
  ".ommmo.",
  "om.o.mo",
  "om...mo",
  ".ommmo.",
  "..ooo..",
];

const PLIERS = [
  "..o.o...",
  ".omomo..",
  ".omomo..",
  ".ommmo..",
  "..omo...",
  ".omdmo..",
  "oaoooao.",
  "oao.oao.",
  "oao.oao.",
  "oao.oao.",
  "oao..oao",
  "oao..oao",
  "oao..oao",
  ".o....o.",
];

const SCREWDRIVER = [
  "..o..",
  "..o..",
  ".omo.",
  ".omo.",
  ".omo.",
  ".omo.",
  ".omo.",
  "ooooo",
  "obBbo",
  "obBbo",
  "obBbo",
  "obbbo",
  "obbbo",
  ".ooo.",
];

/** Vernier calipers, lying flat: a ruled beam, a fixed jaw and a sliding one. 30×12. */
export function calipers(): string[] {
  const p = new Pix(30, 12);
  // Beam with its scale.
  p.box(0, 2, 30, 4, "o", "f");
  p.hl(1, 3, 28, "h");
  for (let x = 13; x < 29; x += 2) p.dot(x, 4, "m");
  for (let x = 13; x < 29; x += 6) p.dot(x, 3, "d");
  // Fixed jaw at the end: a small one up, a long one down.
  p.box(0, 0, 3, 3, "o", "s");
  p.box(0, 5, 4, 6, "o", "s").dot(3, 10, ".").dot(2, 10, "o").dot(3, 9, "o");
  p.vl(1, 6, 4, "f");
  // Sliding jaw and its block.
  p.box(5, 0, 3, 3, "o", "s");
  p.box(5, 1, 7, 6, "o", "m").hl(6, 2, 5, "s");
  p.dot(9, 4, "o").dot(10, 4, "o");
  p.box(5, 5, 4, 6, "o", "s").dot(8, 10, ".").dot(7, 10, "o").dot(8, 9, "o");
  p.vl(6, 7, 3, "f");
  return p.grid();
}

/** A desk lamp with a warm pool of light under its head. 18×24. */
export function lamp(): string[] {
  return [
    "......oooooo......",
    ".....oaaaaaao.....",
    "....oaappaaaao....",
    "...oaaaaaaaaaao...",
    "..oooooooooooooo..",
    "...l.ollllo.l.....",
    ".......oo.........",
    "......omo.........",
    ".....omo..........",
    "....omo...........",
    "...omo............",
    "..ommo............",
    "..ooomo...........",
    "....omo...........",
    ".....omo..........",
    "......omo.........",
    ".......omo........",
    "........omo.......",
    ".........omo......",
    ".........omo......",
    ".......oooooooo...",
    "......oddddddddo..",
    "......ommmmmmmmo..",
    ".......oooooooo...",
  ];
}

/** A potted plant, three leaves up. 14×18. */
export function plant(): string[] {
  return [
    "......oo......",
    ".....onno.....",
    "..oo.onNo.oo..",
    ".onno.oNooNno.",
    ".onNno.oonNo..",
    "..oNno.onNo...",
    "...oNnoonNo...",
    "....ooNnNo....",
    "......oNo.....",
    "...oooooooo...",
    "..otttttttto..",
    "..oooooooooo..",
    "...otttttto...",
    "...ottttxto...",
    "...ottttxto...",
    "....otttxo....",
    "....oooooo....",
  ];
}

/** A window with four panes, sky and a cloud. 26×24. */
export function window(): string[] {
  const p = new Pix(26, 24);
  p.box(0, 0, 26, 22, "o", "f");
  p.box(2, 2, 22, 18, "o", "g");
  p.rect(3, 3, 20, 7, "G");
  p.put(["..hhh...", ".hhhhhh.", "hhhhhhhh"], 5, 5);
  p.hl(2, 10, 22, "o").hl(3, 11, 20, "f").hl(2, 11, 22, "o");
  p.vl(12, 2, 18, "o").vl(13, 2, 18, "o");
  // Sill.
  p.box(0, 21, 26, 3, "o", "f").hl(1, 22, 24, "h");
  return p.grid();
}

/** An open laptop with a cube on the screen. 18×12. */
export function laptop(): string[] {
  const p = new Pix(18, 12);
  p.box(2, 0, 14, 10, "o", "d");
  p.rect(3, 1, 12, 8, "b");
  p.put([".oo.", "oBBo", "obbo", ".oo."], 7, 3);
  p.hl(3, 1, 12, "B");
  p.box(0, 9, 18, 3, "o", "s");
  p.hl(1, 10, 16, "f").dot(8, 10, "m").dot(9, 10, "m");
  return p.grid();
}

/** A run of conveyor belt any width: the belt on top, a side rail with roller bolts, legs. Height 11. `step` slides the belt marks. */
export function conveyor(width: number, step = 0): string[] {
  const p = new Pix(width, 11);
  p.soft(0, 0, width, 3, "o", "d");
  for (let x = 1 + (step % 4); x < width - 1; x += 4) p.dot(x, 1, "m");
  p.box(0, 2, width, 5, "o", "s");
  p.hl(1, 3, width - 2, "f");
  for (let x = 4; x < width - 3; x += 8) p.put(["oo", "om"], x, 4);
  p.box(3, 6, 3, 5, "o", "m").box(width - 6, 6, 3, 5, "o", "m");
  p.hl(1, 6, width - 2, "o");
  return p.grid();
}

/* ---------- little prints ---------- */

export const CUBE = [
  ".oooo.",
  "oppppo",
  "oaaaao",
  "oaaaao",
  "oaaaao",
  ".oooo.",
];

export const CYLINDER = [
  ".oooo.",
  "oBBBBo",
  "obbbbo",
  "obbbbo",
  "obbbbo",
  ".oooo.",
];

export const OCTOPUS = [
  "..oooo..",
  ".ovvvvo.",
  "ovhvvhvo",
  "ovovvovo",
  "ovvvvvvo",
  "ovovovvo",
  "o.o.o.o.",
];

export const GEAR = [
  "..o.o.o..",
  ".oyoyoyo.",
  "oyyyyyyyo",
  ".oyyoyyo.",
  "oyyo.oyyo",
  ".oyyoyyo.",
  "oyyyyyyyo",
  ".oyoyoyo.",
  "..o.o.o..",
];

export const ROCKET = [
  "..o..",
  ".oao.",
  ".ofo.",
  ".obo.",
  ".ofo.",
  "oofoo",
  "oaoao",
  ".olo.",
];

export const PARTS = { cube: CUBE, cylinder: CYLINDER, octopus: OCTOPUS, gear: GEAR, rocket: ROCKET };
export type PartName = keyof typeof PARTS;
