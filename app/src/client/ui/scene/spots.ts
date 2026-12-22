import { CUBE, GEAR, PRINTER_HEAD, PRINTER_HEAD_AT, Pix, conveyor, disc, enclosedPrinter, openPrinter } from "./objects";

/*
 * Small drawings for empty and waiting states, 64×48 pixels each, in full
 * colour (FULL in objects.ts).
 */

export const SPOT_W = 64;
export const SPOT_H = 48;

export const SPOT_NAMES = ["queue-empty", "no-results", "no-prints", "error", "loading"] as const;
export type SpotName = (typeof SPOT_NAMES)[number];

const floor = (p: Pix, from = 2, to = SPOT_W - 2) => {
  for (let x = from; x < to; x += 1) p.dot(x, SPOT_H - 2, x % 9 === 8 ? "." : "s");
};

/** A big spool, 24 px, face on. */
function bigSpool(): string[] {
  const g = disc(24, [
    [12, "o"],
    [11.1, "c"],
    [6.2, "o"],
    [5.3, "f"],
    [2.4, "o"],
    [1.5, "s"],
  ]).map((r) => [...r]);
  // Windings and a glint.
  for (const [x, y] of [
    [6, 4],
    [5, 5],
    [4, 6],
    [4, 7],
  ])
    g[y]![x] = "h";
  for (const [x, y] of [
    [17, 18],
    [18, 17],
    [19, 15],
    [16, 19],
  ])
    if (g[y]![x] === "c") g[y]![x] = "p";
  // Spokes in the hub.
  for (const [x, y] of [
    [12, 7],
    [12, 16],
    [7, 12],
    [16, 12],
  ])
    g[y]![x] = "s";
  return g.map((r) => r.join(""));
}

/** An empty conveyor next to a printer with nothing to do. */
function queueEmpty(): string[] {
  const p = new Pix(SPOT_W, SPOT_H);
  floor(p);
  p.put(enclosedPrinter(), 4, SPOT_H - 2 - 40);
  p.put(conveyor(28), 34, SPOT_H - 2 - 11);
  // Zz over the printer.
  p.put(["oooo", "...o", "..o.", ".o..", "oooo"], 28, 2);
  p.put(["ooo", "..o", ".o.", "ooo"], 34, 0);
  return p.grid();
}

/** A magnifying glass over an empty bin. */
function noResults(): string[] {
  const p = new Pix(SPOT_W, SPOT_H);
  floor(p);
  // The bin, open at the top.
  p.box(6, 24, 34, 21, "o", "b");
  p.hl(7, 25, 32, "B");
  p.rect(7, 26, 32, 3, "o");
  p.rect(8, 27, 30, 1, "d");
  p.box(15, 33, 16, 6, "o", "h");
  p.hl(17, 35, 9, "s").hl(17, 36, 6, "s");
  p.hl(7, 43, 32, "o");
  // The glass: a rim, a lens with a glint, a question in it.
  p.put(disc(22, [
    [11, "o"],
    [10, "m"],
    [8.6, "o"],
    [7.7, "G"],
  ]), 30, 2);
  p.put(["hh.", "h..", "h.."], 36, 7);
  p.put([".ooo.", "o...o", "...o.", "..o..", ".....", "..o.."], 39, 9);
  // Handle.
  for (let i = 0; i < 9; i += 1) p.put(["oo.", "owo", ".oo"], 48 + i, 21 + i);
  return p.grid();
}

/** A full spool beside a clean, empty build plate with a dotted outline of a print to come. */
function noPrints(): string[] {
  const p = new Pix(SPOT_W, SPOT_H);
  floor(p);
  p.put(bigSpool(), 4, SPOT_H - 2 - 24);
  // The plate.
  p.box(30, 38, 30, 4, "o", "m");
  p.hl(31, 39, 28, "s");
  for (let x = 32; x < 58; x += 3) p.dot(x, 40, "d");
  p.rect(33, 42, 2, 4, "o").rect(55, 42, 2, 4, "o");
  // A dotted ghost of a cube, still to come.
  for (let x = 38; x < 52; x += 2) p.dot(x, 22, "m").dot(x + 1, 37, "m");
  for (let y = 22; y < 38; y += 2) p.dot(38, y, "m").dot(51, y + 1, "m");
  // A sparkle: ready when you are.
  p.put([".l.", "lal", ".l."], 54, 16);
  p.put(["l"], 47, 12);
  return p.grid();
}

/** A spool whose filament has come off in a tangle, and a warning sign. */
function error(): string[] {
  const p = new Pix(SPOT_W, SPOT_H);
  floor(p);
  p.put(bigSpool(), 4, SPOT_H - 2 - 24);
  // The tangle, in the filament's colour, outlined.
  // The tangle: a loose scribble of filament running off the spool.
  const tangle = [
    "...........cccc.........",
    ".........cc....cc.......",
    "...ccc..c..ccc...c......",
    "..c...cc..c...c..c..cc..",
    ".c....c.cc.ccc.c.c.c..c.",
    ".c...c..c.c...cc.cc...c.",
    "..c..c..c.c..c.c.c...c..",
    "...cc....c.cc..c..ccc...",
    "....ccc...c...c.........",
    ".......cccccccc.........",
  ];
  p.put(tangle, 24, 30);
  p.hl(26, 39, 2, "c").dot(28, 38, "c").dot(28, 37, "c");
  // Warning sign.
  p.put(
    [
      ".....oo.....",
      "....oyyo....",
      "....oyyo....",
      "...oyooyo...",
      "...oyooyo...",
      "..oyyooyyo..",
      "..oyyooyyo..",
      ".oyyyyyyyyo.",
      ".oyyyooyyyo.",
      "oyyyyyyyyyyo",
      "oooooooooooo",
    ],
    44,
    6,
  );
  return p.grid();
}

/** A printer at work, without its head: the head moves on its own (LOADING_HEAD). */
function loading(): string[] {
  const p = new Pix(SPOT_W, SPOT_H);
  floor(p, 10, 54);
  p.put(openPrinter({ head: false }), LOADING_PRINTER.x, LOADING_PRINTER.y);
  p.put(CUBE, 4, SPOT_H - 2 - CUBE.length);
  p.put(GEAR, 52, SPOT_H - 2 - GEAR.length);
  return p.grid();
}

const LOADING_PRINTER = { x: 16, y: SPOT_H - 2 - 38 } as const;

/** Where the moving toolhead sits in the loading drawing, and how far it travels either side. */
export const LOADING_HEAD = {
  grid: PRINTER_HEAD,
  x: LOADING_PRINTER.x + PRINTER_HEAD_AT.x,
  y: LOADING_PRINTER.y + PRINTER_HEAD_AT.y,
  travel: 5,
} as const;

const BUILD: Record<SpotName, () => string[]> = {
  "queue-empty": queueEmpty,
  "no-results": noResults,
  "no-prints": noPrints,
  error,
  loading,
};
const built = new Map<SpotName, string[]>();

export function spotOf(name: SpotName): string[] {
  let grid = built.get(name);
  if (!grid) built.set(name, (grid = BUILD[name]()));
  return grid;
}
