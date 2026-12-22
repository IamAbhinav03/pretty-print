import type { Palette } from "../pixel/sprite";
import {
  CUBE,
  CYLINDER,
  GEAR,
  OCTOPUS,
  Pix,
  ROCKET,
  binShelves,
  boxes,
  calipers,
  conveyor,
  enclosedPrinter,
  lamp,
  laptop,
  openPrinter,
  pegboard,
  plant,
  spool,
  spoolRack,
  stool,
  window,
  workbench,
} from "./objects";

/*
 * Page backgrounds: wide makerspace scenes, 360×92 pixels, built from the
 * objects. A scene is a still picture plus two kinds of life: a strip of
 * parts that drifts along a conveyor, and nozzles that glow.
 */

export const SCENE_W = 360;
export const SCENE_H = 92;
/** The parts on a conveyor repeat this far apart, so the drift loops seamlessly. */
export const DRIFT_PERIOD = 40;

export type Glow = { x: number; y: number; w: number; h: number };
export type Drift = { grid: string[]; x: number; y: number; w: number; h: number };
export type Scene = { base: string[]; drift: Drift | null; glows: Glow[] };

export const SCENE_NAMES = ["print", "queue", "prints", "plates", "printers", "signin"] as const;
export type SceneName = (typeof SCENE_NAMES)[number];

/** The floor everything stands on: its top row. */
const FLOOR = SCENE_H - 2;

class Composer {
  readonly p = new Pix(SCENE_W, SCENE_H);
  readonly glows: Glow[] = [];
  drift: Drift | null = null;
  constructor() {
    // A quiet floor line, broken now and then like floorboards.
    for (let x = 0; x < SCENE_W; x += 1) if (x % 48 !== 47) this.p.dot(x, FLOOR, "s");
    this.p.hl(0, FLOOR + 1, SCENE_W, "f");
  }
  /** Stand a grid on the floor (or on something `lift` px up) at x. */
  stand(grid: string[], x: number, lift = 0, map?: Record<string, string>) {
    this.p.put(grid, x, FLOOR - lift - grid.length, map);
    return this;
  }
  /** Hang a grid on the wall with its top at y. */
  hang(grid: string[], x: number, y: number, map?: Record<string, string>) {
    this.p.put(grid, x, y, map);
    return this;
  }
  /** An enclosed printer whose nozzle glows. */
  glowingPrinter(x: number, lift = 0) {
    const g = enclosedPrinter();
    this.stand(g, x, lift);
    const top = FLOOR - lift - g.length;
    this.glows.push({ x: x + 14, y: top + 17, w: 2, h: 1 });
    return this;
  }
  /** A conveyor from x, `width` wide, with parts drifting along it. */
  belt(x: number, width: number) {
    const c = conveyor(width);
    this.stand(c, x);
    const parts = [CUBE, OCTOPUS, CYLINDER, GEAR, ROCKET];
    const h = 9;
    const strip = new Pix(width + DRIFT_PERIOD * 2, h);
    for (let i = 0, px = 4; px < strip.w; i += 1, px += DRIFT_PERIOD) {
      const part = parts[i % parts.length]!;
      strip.put(part, px, h - part.length);
    }
    this.drift = { grid: strip.grid(), x, y: FLOOR - c.length - h, w: width, h };
    return this;
  }
  done(): Scene {
    return { base: this.p.grid(), drift: this.drift, glows: this.glows };
  }
}

const BENCH_H = 18;

function print(): Scene {
  const s = new Composer();
  s.hang(window(), 18, 14);
  s.stand(workbench(150), 62);
  s.hang(pegboard(), 108, 20);
  s.stand(laptop(), 78, BENCH_H);
  s.stand(spool(), 104, BENCH_H, { c: "a" }).stand(spool(), 118, BENCH_H, { c: "b" }).stand(spool(true), 133, BENCH_H, { c: "n" });
  s.stand(calipers(), 148, BENCH_H);
  s.stand(lamp(), 186, BENCH_H);
  s.stand(stool(), 228);
  s.stand(plant(), 262);
  s.stand(boxes(), 300);
  s.stand(spool(true), 324, 0, { c: "v" });
  return s.done();
}

function queue(): Scene {
  const s = new Composer();
  s.glowingPrinter(14);
  s.belt(50, 254);
  s.stand(openPrinter(), 312);
  return s.done();
}

function prints(): Scene {
  const s = new Composer();
  s.stand(binShelves(), 16).stand(binShelves(), 64);
  s.stand(boxes(), 120);
  s.stand(stool(), 150);
  s.stand(plant(), 236);
  s.stand(binShelves(), 260).stand(binShelves(), 308);
  return s.done();
}

function plates(): Scene {
  const s = new Composer();
  s.stand(workbench(96), 12);
  s.glowingPrinter(22, BENCH_H);
  s.stand(openPrinter(), 60, BENCH_H);
  s.stand(spoolRack(), 128);
  s.stand(plant(), 184);
  s.hang(window(), 216, 12);
  s.stand(workbench(96), 252);
  s.stand(enclosedPrinter(), 260, BENCH_H);
  s.stand(laptop(), 298, BENCH_H);
  s.stand(spool(), 322, BENCH_H, { c: "y" });
  return s.done();
}

function printers(): Scene {
  const s = new Composer();
  s.stand(enclosedPrinter(), 12);
  s.stand(openPrinter(), 50);
  s.glowingPrinter(90);
  s.stand(spoolRack(), 132);
  s.stand(plant(), 184);
  s.stand(enclosedPrinter(), 210);
  s.glowingPrinter(248);
  s.stand(openPrinter(), 286);
  s.stand(boxes(), 326);
  return s.done();
}

function signin(): Scene {
  const s = new Composer();
  s.hang(window(), 14, 10);
  s.stand(spoolRack(), 48);
  s.hang(pegboard(), 186, 12);
  s.stand(workbench(130), 102);
  s.glowingPrinter(112, BENCH_H);
  s.stand(laptop(), 150, BENCH_H);
  s.stand(lamp(), 200, BENCH_H);
  s.stand(stool(), 240);
  s.stand(plant(), 262);
  s.stand(binShelves(), 282);
  s.stand(boxes(), 334);
  return s.done();
}

const BUILD: Record<SceneName, () => Scene> = { print, queue, prints, plates, printers, signin };
const built = new Map<SceneName, Scene>();

export function sceneOf(name: SceneName): Scene {
  let scene = built.get(name);
  if (!scene) built.set(name, (scene = BUILD[name]()));
  return scene;
}

/*
 * Tones. Background scenes are drawn in tints a step or two off the page, so
 * they read as an illustration behind the work and never compete with it.
 */
export type Tone = "soft" | "night";

export const TONES: Record<Tone, Palette> = {
  // On the lavender ground, #F5F4FA.
  soft: {
    o: "#d6d3e6",
    d: "#dedbec",
    m: "#e3e1ef",
    s: "#e6e4f1",
    f: "#edecf6",
    h: "#f9f8fc",
    g: "#e7e9f7",
    G: "#f1f2fb",
    a: "#f2d9d4",
    p: "#f5e3df",
    b: "#dbe0f5",
    B: "#e6e9f8",
    y: "#f2e5cf",
    v: "#e3dcf7",
    n: "#d7e9e2",
    N: "#cfe2da",
    l: "#f8e7a8",
    w: "#ebe0da",
    u: "#f1e8e3",
    x: "#e1d6cf",
    k: "#eee4d8",
    K: "#e5d9ca",
    t: "#efdbd3",
    c: "#f2d9d4",
  },
  // On the night sidebar, #1B1A2E.
  night: {
    o: "#3a3956",
    d: "#262540",
    m: "#2b2a45",
    s: "#24233c",
    f: "#29283f",
    h: "#302f4a",
    g: "#262a47",
    G: "#2d3252",
    a: "#43293a",
    p: "#4a3141",
    b: "#252c55",
    B: "#2d355c",
    y: "#3d3430",
    v: "#2f2856",
    n: "#1f383b",
    N: "#1d3135",
    l: "#a08840",
    w: "#352b35",
    u: "#3b3139",
    x: "#2c2430",
    k: "#383136",
    K: "#302a31",
    t: "#3e2b35",
    c: "#43293a",
  },
};
