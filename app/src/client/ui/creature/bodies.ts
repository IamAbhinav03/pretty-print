/*
 * The eight base bodies every creature is grown from. Original designs.
 *
 * Each is drawn on a 24×24 canvas with its feet on the bottom row:
 *
 *   o outline    b body    a accent (ears, horns, beak), shaded
 *   q accent, never shaded (gills, fins, bolts, lights)
 *   u stem       E white (cap spots, shine)
 *
 * Shading, belly, pattern, face, arms, feet and accessories are added in
 * genome.ts, so the drawings here are flat silhouettes plus anchors.
 */

export const BODY_NAMES = ["blob", "cat", "bird", "dragon", "robot", "mushroom", "axolotl", "ghost"] as const;
export type BodyName = (typeof BODY_NAMES)[number];

export type Pt = readonly [number, number];

export type BodyDef = {
  name: BodyName;
  /** What people call it in the kit. */
  label: string;
  /** 24 rows of 24 characters. */
  grid: readonly string[];
  /** Top-left of each 2×2 eye. */
  eyes: readonly [Pt, Pt];
  /** Left pixel of the mouth (mouths are drawn centred on the gap between columns 11 and 12). */
  mouthY: number;
  /** Left pixel of each 2×1 cheek. */
  cheeks: readonly [Pt, Pt];
  /** Left column of each 4-wide foot, or null for no feet (it floats). */
  feet: readonly [number, number] | null;
  /** The colour feet are drawn in. */
  footChar?: string;
  /** Row the arms join the body at, or null for none. */
  armY: number | null;
  /** The character arms are drawn in. */
  armChar?: string;
  /** Rows that may be dropped (squash) or doubled (stretch), top first. */
  squash: readonly [number, number];
  /** Centre column and top row where a hat sits. */
  hat: Pt;
  /** Row a scarf wraps around. */
  neck: number;
  /** False where a scarf would look silly. */
  scarf?: boolean;
  /** Where a belly goes, if the genome has one. */
  belly: { cx: number; cy: number; rx: number; ry: number } | null;
  /** No pattern inside this box: [x0, y0, x1, y1]. */
  face: readonly [number, number, number, number];
  /** Mouth style for the resting face. */
  mouth: "dot" | "smile" | "cat" | "wide" | "beak" | "grille" | "fang";
  /** Characters that count as "body" for shading and pattern. */
  skin?: string;
  /** A curl or tuft on top, cleared when a hat, antenna or sprout sits there: [x0, y0, x1, y1]. */
  crest?: readonly [number, number, number, number];
  /** Two bottom hems that swap while it moves (ghost). */
  hems?: readonly [readonly string[], readonly string[]];
};

/** Mirror a 12-wide half into a 24-wide row. */
const sym = (half: readonly string[]): string[] => half.map((r) => r + [...r].reverse().join(""));

/** Draw `parts` (absolute x, y, row text) over a grid. "." leaves what is there. */
function over(grid: string[], parts: ReadonlyArray<readonly [number, number, string]>): string[] {
  const out = grid.map((r) => [...r]);
  for (const [x, y, text] of parts) {
    [...text].forEach((ch, i) => {
      if (ch !== "." && out[y] && x + i < 24) out[y]![x + i] = ch;
    });
  }
  return out.map((r) => r.join(""));
}

const EMPTY = "............";
const pad = (rows: string[], total = 24) => [...rows, ...Array.from({ length: total - rows.length }, () => EMPTY + EMPTY)];

/* ------------------------------------------------------------------ */

const blob: BodyDef = {
  name: "blob",
  label: "Mochi",
  grid: pad(
    over(
      sym([
        EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY,
        "............",
        "........oooo",
        "......oobbbb",
        ".....obbbbbb",
        "....obbbbbbb",
        "...obbbbbbbb",
        "...obbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "...obbbbbbbb",
        "....oobbbbbb",
        "......oooooo",
      ]),
      // A little curl of dough on top.
      [
        [12, 5, "oo"],
        [11, 6, "obbo"],
        [13, 7, "b"],
      ],
    ),
  ),
  eyes: [
    [8, 13],
    [14, 13],
  ],
  mouthY: 15,
  cheeks: [
    [5, 15],
    [17, 15],
  ],
  feet: [7, 13],
  armY: 16,
  squash: [16, 17],
  hat: [12, 7],
  crest: [10, 4, 15, 6],
  neck: 16,
  belly: { cx: 11.5, cy: 18.5, rx: 5.5, ry: 2.6 },
  face: [5, 11, 18, 16],
  mouth: "smile",
};

const cat: BodyDef = {
  name: "cat",
  label: "Whisk",
  grid: pad(
    over(
      sym([
        EMPTY, EMPTY,
        "............",
        "..oo........",
        "..oao.......",
        "..oaao......",
        "..oaaao.....",
        "..obaaaooooo",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "...obbbbbbbb",
        "....oobbbbbb",
        "......obbbbb",
        ".....obbbbbb",
        ".....obbbbbb",
        ".....obbbbbb",
        "......oooooo",
      ]),
      [],
    ),
  ),
  eyes: [
    [7, 11],
    [15, 11],
  ],
  mouthY: 13,
  cheeks: [
    [4, 13],
    [18, 13],
  ],
  feet: [7, 13],
  armY: 18,
  squash: [10, 18],
  hat: [12, 7],
  neck: 16,
  belly: { cx: 11.5, cy: 19, rx: 3.2, ry: 2.2 },
  face: [4, 9, 19, 15],
  mouth: "cat",
};

const bird: BodyDef = {
  name: "bird",
  label: "Peep",
  grid: pad(
    over(
      sym([
        EMPTY, EMPTY, EMPTY, EMPTY, EMPTY,
        "............",
        "........oooo",
        "......oobbbb",
        ".....obbbbbb",
        "....obbbbbbb",
        "...obbbbbbbb",
        "...obbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "...obbbbbbbb",
        "...obbbbbbbb",
        "....oobbbbbb",
        "......oooooo",
      ]),
      // A tuft of feathers.
      [
        [10, 3, "oo"],
        [13, 3, "o"],
        [9, 4, "obo"],
        [12, 4, "obo"],
        [10, 5, "ob"],
        [12, 5, "bo"],
        [11, 6, "bb"],
      ],
    ),
  ),
  eyes: [
    [8, 11],
    [14, 11],
  ],
  mouthY: 13,
  cheeks: [
    [5, 13],
    [17, 13],
  ],
  feet: [7, 13],
  footChar: "a",
  armY: 15,
  armChar: "a",
  squash: [15, 16],
  hat: [12, 6],
  crest: [8, 2, 15, 5],
  neck: 15,
  belly: { cx: 11.5, cy: 18, rx: 5.5, ry: 3.2 },
  face: [5, 9, 18, 15],
  mouth: "beak",
};

const dragon: BodyDef = {
  name: "dragon",
  label: "Ember",
  grid: pad(
    over(
      sym([
        EMPTY, EMPTY, EMPTY,
        "....oo......",
        "...oaao.....",
        "...oaao.....",
        "...obaoooooo",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "..obbbbbbbbb",
        "...obbbbbbbb",
        "....obbbbbbb",
        "....obbbbbbb",
        "....obbbbbbb",
        "....obbbbbbb",
        "....obbbbbbb",
        ".....obbbbbb",
        "......oooooo",
      ]),
      // A short tail lying to the right.
      [
        [20, 18, "oo"],
        [19, 19, "bbqo"],
        [18, 20, "bbbqqo"],
        [18, 21, "oooooo"],
        // Wing nubs on the back of the head.
        [0, 8, "oo"],
        [0, 9, "oao"],
        [1, 10, "oa"],
        [22, 8, "oo"],
        [21, 9, "oao"],
        [21, 10, "ao"],
      ],
    ),
  ),
  eyes: [
    [7, 10],
    [15, 10],
  ],
  mouthY: 12,
  cheeks: [
    [4, 12],
    [18, 12],
  ],
  feet: [6, 14],
  armY: 16,
  squash: [9, 17],
  hat: [12, 6],
  neck: 14,
  belly: { cx: 11.5, cy: 18, rx: 4, ry: 3.4 },
  face: [4, 8, 19, 14],
  mouth: "fang",
};

const robot: BodyDef = {
  name: "robot",
  label: "Bolt",
  grid: pad(
    over(
      sym([
        EMPTY, EMPTY, EMPTY, EMPTY, EMPTY,
        ".....ooooooo",
        "....obbbbbbb",
        "....obbbbbbb",
        "....obbbbbbb",
        "....obbbbbbb",
        "....obbbbbbb",
        "....obbbbbbb",
        "....obbbbbbb",
        "....obbbbbbb",
        "....obbbbbbb",
        ".....ooooooo",
        "........oaaa",
        ".....ooooooo",
        ".....obbbbbb",
        ".....obbbbbb",
        ".....obbbbbb",
        "......oooooo",
      ]),
      [
        // Bolts on the sides of the head.
        [2, 8, "oo"],
        [1, 9, "oqq"],
        [1, 10, "oqq"],
        [2, 11, "oo"],
        [20, 8, "oo"],
        [21, 9, "qqo"],
        [21, 10, "qqo"],
        [20, 11, "oo"],
        // Lights on the chest.
        [9, 19, "E"],
        [11, 19, "q"],
        [13, 19, "q"],
      ],
    ),
  ),
  eyes: [
    [7, 9],
    [15, 9],
  ],
  mouthY: 12,
  cheeks: [
    [5, 11],
    [17, 11],
  ],
  feet: [6, 14],
  footChar: "n",
  armY: 18,
  armChar: "n",
  squash: [10, 19],
  hat: [12, 5],
  neck: 16,
  belly: null,
  face: [5, 7, 18, 13],
  mouth: "grille",
};

const mushroom: BodyDef = {
  name: "mushroom",
  label: "Puff",
  grid: pad(
    over(
      sym([
        EMPTY, EMPTY, EMPTY, EMPTY, EMPTY,
        ".......ooooo",
        ".....oobbbbb",
        "...oobbbbbbb",
        "..obbbbbbbbb",
        ".obbbbbbbbbb",
        "obbbbbbbbbbb",
        "obbbbbbbbbbb",
        ".ooooooooooo",
        "....ouuuuuuu",
        "...ouuuuuuuu",
        "...ouuuuuuuu",
        "...ouuuuuuuu",
        "...ouuuuuuuu",
        "...ouuuuuuuu",
        "...ouuuuuuuu",
        "....ouuuuuuu",
        ".....ooooooo",
      ]),
      // White spots on the cap.
      [
        [8, 7, "EE"],
        [7, 8, "EEE"],
        [15, 8, "EE"],
        [15, 9, "EE"],
        [3, 10, "EE"],
        [19, 10, "E"],
        [18, 11, "EE"],
        [11, 10, "E"],
      ],
    ),
  ),
  eyes: [
    [8, 15],
    [14, 15],
  ],
  mouthY: 17,
  cheeks: [
    [5, 17],
    [17, 17],
  ],
  feet: [7, 13],
  footChar: "U",
  armY: 17,
  armChar: "u",
  squash: [17, 18],
  hat: [12, 5],
  neck: 18,
  scarf: false,
  belly: null,
  face: [4, 13, 19, 20],
  mouth: "smile",
  skin: "bu",
};

const axolotl: BodyDef = {
  name: "axolotl",
  label: "Lotl",
  grid: pad(
    over(
      sym([
        EMPTY, EMPTY, EMPTY, EMPTY, EMPTY,
        "............",
        ".......ooooo",
        ".....oobbbbb",
        "....obbbbbbb",
        "...obbbbbbbb",
        "...obbbbbbbb",
        "...obbbbbbbb",
        "...obbbbbbbb",
        "...obbbbbbbb",
        "....obbbbbbb",
        ".....oobbbbb",
        "......obbbbb",
        "......obbbbb",
        "......obbbbb",
        "......obbbbb",
        "......obbbbb",
        "......oooooo",
      ]),
      [
        // Three feathery gills each side.
        [1, 4, "oo"],
        [21, 4, "oo"],
        [0, 5, "oqqo"],
        [20, 5, "oqqo"],
        [1, 6, "oqqo"],
        [19, 6, "oqqo"],
        [2, 7, "oqq"],
        [19, 7, "qqo"],
        [0, 9, "ooo"],
        [21, 9, "ooo"],
        [0, 10, "oqqq"],
        [20, 10, "qqqo"],
        [0, 11, "ooo"],
        [21, 11, "ooo"],
        [2, 12, "oq"],
        [20, 12, "qo"],
        [1, 13, "oqo"],
        [20, 13, "oqo"],
        [0, 14, "oqo"],
        [21, 14, "oqo"],
        [0, 15, "oo"],
        [22, 15, "oo"],
        // A little tail fin.
        [18, 18, "oo"],
        [18, 19, "bqo"],
        [18, 20, "bqo"],
      ],
    ),
  ),
  eyes: [
    [6, 10],
    [16, 10],
  ],
  mouthY: 12,
  cheeks: [
    [5, 13],
    [17, 13],
  ],
  feet: [7, 13],
  armY: 17,
  squash: [10, 17],
  hat: [12, 6],
  neck: 15,
  belly: { cx: 11.5, cy: 18.5, rx: 3.2, ry: 2.4 },
  face: [4, 8, 19, 14],
  mouth: "wide",
};

const ghost: BodyDef = {
  name: "ghost",
  label: "Boo",
  grid: pad(
    sym([
      EMPTY, EMPTY, EMPTY, EMPTY,
      "............",
      "........oooo",
      "......oobbbb",
      ".....obbbbbb",
      "....obbbbbbb",
      "...obbbbbbbb",
      "...obbbbbbbb",
      "...obbbbbbbb",
      "...obbbbbbbb",
      "...obbbbbbbb",
      "...obbbbbbbb",
      "...obbbbbbbb",
      "...obbbbbbbb",
      "...obbbbbbbb",
      "...obbbbbbbb",
      "...obbbbbbbb",
      "...obbbbbbbb",
    ]),
  ),
  hems: [
    ["...obbbbbbbbbbbbbbbbo...", "...obbbbbbbbbbbbbbbbo...", "....obboobboobboobbo....", ".....oo..oo..oo..oo....."],
    ["...obbbbbbbbbbbbbbbbo...", "...obbbbbbbbbbbbbbbbo...", "...oboobboobboobboobo...", "....o..oo..oo..oo..o...."],
  ],
  eyes: [
    [8, 11],
    [14, 11],
  ],
  mouthY: 14,
  cheeks: [
    [5, 13],
    [17, 13],
  ],
  feet: null,
  armY: 15,
  squash: [15, 16],
  hat: [12, 5],
  neck: 16,
  belly: null,
  face: [5, 9, 18, 16],
  mouth: "dot",
};

export const BODIES: Record<BodyName, BodyDef> = { blob, cat, bird, dragon, robot, mushroom, axolotl, ghost };
