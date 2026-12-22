import { box, cylinder, extrude, lathe, rotateZ, sitOnBed, standUp, translate, type Tri } from "./stl";

/*
 * The demo models: real, printable shapes made in code, 15–120 mm. Each sits
 * centred on the origin with its base on z = 0.
 */

type V2 = [number, number];

const arc = (cx: number, cy: number, r: number, from: number, to: number, steps: number): V2[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });

function calibrationCube(): Tri[] {
  return box(-10, -10, 0, 10, 10, 20);
}

function cableSpool(): Tri[] {
  return [...cylinder(28, 3), ...cylinder(12, 30, 3), ...cylinder(28, 3, 33)];
}

function gear(): Tri[] {
  const teeth = 18;
  const outline: V2[] = [];
  for (let i = 0; i < teeth; i += 1) {
    const a = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    outline.push([25 * Math.cos(a), 25 * Math.sin(a)]);
    outline.push([30 * Math.cos(a + step * 0.25), 30 * Math.sin(a + step * 0.25)]);
    outline.push([30 * Math.cos(a + step * 0.5), 30 * Math.sin(a + step * 0.5)]);
    outline.push([25 * Math.cos(a + step * 0.75), 25 * Math.sin(a + step * 0.75)]);
  }
  return [...extrude(outline, 0, 7), ...cylinder(9, 6, 7)];
}

function wallHook(): Tri[] {
  const outline: V2[] = [
    [0, 64],
    ...arc(14, 14, 14, Math.PI, Math.PI * 2, 18),
    [28, 26],
    [20, 26],
    ...arc(14, 14, 6, 0, -Math.PI, 12),
    [8, 64],
  ];
  return [...extrude(outline, 0, 10), ...box(-6, 50, 0, 14, 66, 4)];
}

function shelfBracket(): Tri[] {
  const outline: V2[] = [
    [0, 0],
    [55, 0],
    [55, 5],
    [12, 5],
    [5, 12],
    [5, 45],
    [0, 45],
  ];
  return standUp(extrude(outline, 0, 25));
}

function deskVase(): Tri[] {
  return lathe(
    [
      [0, 0],
      [24, 0],
      [30, 18],
      [29, 40],
      [20, 62],
      [17, 76],
      [23, 92],
      [0, 92],
    ],
    64,
  );
}

function phoneStand(): Tri[] {
  const outline: V2[] = [
    [0, 0],
    [90, 0],
    [90, 8],
    [80, 8],
    [80, 18],
    [74, 18],
    [74, 8],
    [40, 8],
    [16, 85],
    [6, 85],
    [30, 8],
    [0, 8],
  ];
  return standUp(extrude(outline, 0, 70));
}

function heartKeychain(): Tri[] {
  const outline: V2[] = [];
  for (let i = 0; i < 64; i += 1) {
    const t = (i / 64) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    outline.push([x * 1.25, y * 1.25]);
  }
  return [...extrude(outline, 0, 4), ...translate(cylinder(4, 4, 0, 24), [0, 18, 0])];
}

function partsBox(): Tri[] {
  const [w, d, h, t] = [60, 40, 30, 2];
  return [
    ...box(0, 0, 0, w, d, t),
    ...box(0, 0, t, w, t, h),
    ...box(0, d - t, t, w, d, h),
    ...box(0, t, t, t, d - t, h),
    ...box(w - t, t, t, w, d - t, h),
  ];
}

function partsBoxLid(): Tri[] {
  return [...box(0, 0, 0, 60, 40, 2.4), ...box(2.2, 2.2, 2.4, 57.8, 37.8, 6)];
}

function hexBolt(): Tri[] {
  const hex: V2[] = Array.from({ length: 6 }, (_, i) => [10 * Math.cos((i * Math.PI) / 3), 10 * Math.sin((i * Math.PI) / 3)]);
  return [...extrude(hex, 0, 7), ...cylinder(5, 42, 7, 32)];
}

function deskOctopus(): Tri[] {
  const head = lathe(
    [
      [0, 9],
      [13, 10],
      [18, 18],
      [19, 28],
      [15, 38],
      [8, 44],
      [0, 45],
    ],
    48,
  );
  const leg = lathe(
    [
      [0, 0],
      [3.5, 0],
      [4.5, 6],
      [4, 13],
      [0, 13],
    ],
    20,
  );
  const legs = Array.from({ length: 8 }, (_, i) => translate(leg, [12 * Math.cos((i * Math.PI) / 4), 12 * Math.sin((i * Math.PI) / 4), 0])).flat();
  return [...head, ...legs];
}

function modelRocket(): Tri[] {
  const body = lathe(
    [
      [0, 0],
      [10, 0],
      [12, 4],
      [12, 62],
      [9, 78],
      [4, 88],
      [0, 92],
    ],
    48,
  );
  const fin = standUp(
    extrude(
      [
        [10, 0],
        [26, 0],
        [12, 28],
      ],
      -1.2,
      1.2,
    ),
  );
  return [...body, ...[0, 1, 2].flatMap((k) => rotateZ(fin, (k * Math.PI * 2) / 3))];
}

function cableClip(): Tri[] {
  const outline: V2[] = [...arc(0, 0, 9, -Math.PI * 0.25, Math.PI * 1.25, 20), ...arc(0, 0, 6, Math.PI * 1.25, -Math.PI * 0.25, 16)];
  return [...extrude(outline, 0, 8), ...box(-14, -12, 0, 14, -8, 8)];
}

export type DemoModel = {
  key: string;
  /** The file name people would have uploaded. */
  fileName: string;
  build: () => Tri[];
  /** What people call it. */
  titles: string[];
};

export const DEMO_MODELS: DemoModel[] = [
  { key: "cube", fileName: "calibration-cube.stl", build: calibrationCube, titles: ["Calibration cube", "Tolerance test", "Dice blank"] },
  { key: "spool", fileName: "cable-spool.stl", build: cableSpool, titles: ["Cable spool", "Thread bobbin", "Solder spool"] },
  { key: "gear", fileName: "spur-gear-18t.stl", build: gear, titles: ["Planetary gear", "Clock gear", "Robot drive gear"] },
  { key: "hook", fileName: "wall-hook.stl", build: wallHook, titles: ["Wall hook", "Headphone hook", "Bag hook"] },
  { key: "bracket", fileName: "shelf-bracket.stl", build: shelfBracket, titles: ["Shelf bracket", "Motor mount", "Corner brace"] },
  { key: "vase", fileName: "desk-vase.stl", build: deskVase, titles: ["Desk vase", "Spiral vase", "Plant pot"] },
  { key: "stand", fileName: "phone-stand_v3.stl", build: phoneStand, titles: ["Phone stand", "Tablet stand", "Book rest"] },
  { key: "keychain", fileName: "heart-keychain.stl", build: heartKeychain, titles: ["Heart keychain", "Club keychain", "Bag charm"] },
  { key: "box", fileName: "parts-box.stl", build: partsBox, titles: ["Parts box", "Pill box", "Electronics enclosure"] },
  { key: "lid", fileName: "parts-box-lid.stl", build: partsBoxLid, titles: ["Box lid", "Enclosure lid"] },
  { key: "bolt", fileName: "m10-hex-bolt.stl", build: hexBolt, titles: ["M10 bolt", "Tripod screw", "Knob bolt"] },
  { key: "octopus", fileName: "desk-octopus.stl", build: deskOctopus, titles: ["Desk octopus", "Flexi octopus", "Octopus mascot"] },
  { key: "rocket", fileName: "model-rocket.stl", build: modelRocket, titles: ["Model rocket", "Rocket ornament", "Science fair rocket"] },
  { key: "clip", fileName: "cable-clip.stl", build: cableClip, titles: ["Cable clip", "Desk cable tidy", "Tube clip"] },
].map((m) => ({ ...m, build: () => sitOnBed(m.build()) }));
