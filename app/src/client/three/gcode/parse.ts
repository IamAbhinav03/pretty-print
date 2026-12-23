/**
 * G-code → toolpath segments, for the sliced preview. Pure: no DOM, no
 * three.js, so it runs in a worker and in tests.
 *
 * Reads what Bambu Studio writes (and PrusaSlicer / Orca, near enough):
 *   G0 G1           straight moves
 *   G2 G3           arcs (and helices), cut into short straight pieces
 *   G90 G91         absolute / relative X Y Z (and E, until M82/M83 have said)
 *   M82 M83         absolute / relative E
 *   G92             set a position without moving
 *   T<n>            which filament
 *   F               feed rate, for each layer's time
 *   M73 R           minutes left (Bambu, Prusa), to fit the layer times to the slicer's
 *   ; CHANGE_LAYER  a new layer; ; Z_HEIGHT: and ; LAYER_HEIGHT: describe it
 *   ; FEATURE:      what the next moves are for; ; LINE_WIDTH: how wide
 *
 * Moves before the first layer (the start G-code: purge lines, homing) and
 * after the end G-code starts are followed but not drawn.
 *
 * Output: typed arrays, one entry per segment, ready to hand to the GPU.
 * `order` counts every move in its layer (extrusions and travels together),
 * which is what the scrubber walks through.
 */
import { OTHER_FEATURE, FEATURES, featureId } from "./features";

export type Vec3 = [number, number, number];

export type Extrusions = {
  count: number;
  /** x, y, z per segment. */
  start: Float32Array;
  end: Float32Array;
  /** Line width and layer height per segment, mm. */
  shape: Float32Array;
  feature: Uint8Array;
  tool: Uint8Array;
  layer: Uint32Array;
  order: Uint32Array;
};

export type Travels = {
  count: number;
  start: Float32Array;
  end: Float32Array;
  layer: Uint32Array;
  order: Uint32Array;
};

export type GcodeInfo = {
  /** Total time the slicer predicts, seconds. */
  seconds: number | null;
  grams: number | null;
  /** Colours of the filaments, by T number. */
  filamentColours: string[];
};

export type Toolpaths = {
  extrusions: Extrusions;
  travels: Travels;
  /** Per layer, from the bottom: the top of the layer and its thickness. */
  layerZ: Float32Array;
  layerHeight: Float32Array;
  /** Per layer: how many moves it has (the scrubber's range). */
  layerMoves: Uint32Array;
  /** Per feature id: how many extrusion segments. */
  featureCounts: Uint32Array;
  /**
   * Per layer: seconds and mm of filament (as fed, E). The times come from the
   * feed rates, scaled so they add up to what the slicer says the layers take.
   */
  layerSeconds: Float32Array;
  layerFilament: Float32Array;
  /** Per feature id: seconds and mm of filament, as for the layers. */
  featureSeconds: Float32Array;
  featureFilament: Float32Array;
  /** Per T number: mm of filament. */
  toolFilament: Float32Array;
  /** The T numbers used. */
  tools: number[];
  /** Round the extrusions only. Null if nothing is extruded. */
  bounds: { min: Vec3; max: Vec3 } | null;
  info: GcodeInfo;
};

/* ---------- growable typed arrays ---------- */

type Typed = Float32Array | Uint32Array | Uint8Array;

class Grow<T extends Typed> {
  data: T;
  length = 0;
  constructor(private make: (n: number) => T, capacity = 4096) {
    this.data = make(capacity);
  }
  reserve(extra: number) {
    if (this.length + extra <= this.data.length) return;
    let size = this.data.length * 2;
    while (size < this.length + extra) size *= 2;
    const next = this.make(size);
    next.set(this.data.subarray(0, this.length) as never);
    this.data = next;
  }
  push(v: number) {
    if (this.length === this.data.length) this.reserve(1);
    this.data[this.length++] = v;
  }
  done(): T {
    return this.data.slice(0, this.length) as T;
  }
}

const f32 = (n: number) => new Float32Array(n);
const u32 = (n: number) => new Uint32Array(n);
const u8 = (n: number) => new Uint8Array(n);

/* ---------- reading numbers fast ---------- */

const NONE = Number.NaN;

/** The value after `letter` in a command line (no comment), or NaN. Letters are matched upper-case. */
function param(line: string, letter: number): number {
  const n = line.length;
  for (let i = 1; i < n; i += 1) {
    const c = line.charCodeAt(i);
    if (c === letter || c === letter + 32) {
      const prev = line.charCodeAt(i - 1);
      // A parameter starts after a space (or right after the command word, which has digits).
      if (prev === 32 || prev === 9) return parseFloat(line.slice(i + 1, nextSpace(line, i + 1)));
    }
  }
  return NONE;
}

function nextSpace(line: string, from: number) {
  for (let i = from; i < line.length; i += 1) {
    const c = line.charCodeAt(i);
    if (c === 32 || c === 9) return i;
  }
  return line.length;
}

const X = 88;
const Y = 89;
const Z = 90;
const E = 69;
const I = 73;
const J = 74;
const R = 82;
const P = 80;
const F = 70;

/** "33m 25s", "1d 2h 3m 4s" → seconds. */
function durationOf(text: string): number | null {
  let total = 0;
  let found = false;
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*([dhms])/g)) {
    found = true;
    total += Number(m[1]) * { d: 86400, h: 3600, m: 60, s: 1 }[m[2] as "d" | "h" | "m" | "s"];
  }
  return found ? total : null;
}

/* ---------- the parser ---------- */

export type Parser = {
  /** Feed some text. Lines may be split across calls. */
  feed(text: string): void;
  finish(): Toolpaths;
};

export function createParser(): Parser {
  // Where the head is, and how moves are read.
  let x = 0;
  let y = 0;
  let z = 0;
  let e = 0;
  let absXYZ = true;
  let absE = true;
  // Once the file says M82 or M83, E belongs to those: G90 / G91 (a tool change
  // or a z-hop wrapped in G91 … G90) must not flip it back (Klipper, Bambu).
  let eModeSet = false;
  let tool = 0;
  let feature = OTHER_FEATURE;
  let width = 0.45;
  let ended = false;
  /** mm/s. */
  let speed = 50;
  /** Minutes left as the first layer starts, from M73 R. */
  let leftAtStart: number | null = null;
  /** Bambu's "model printing time": the layers alone, without the start G-code. */
  let modelSeconds: number | null = null;

  // Layers.
  let layer = -1;
  let order = 0;
  const layerZ = new Grow(f32, 256);
  const layerHeight = new Grow(f32, 256);
  const layerMoves = new Grow(u32, 256);
  const layerSeconds = new Grow(f32, 256);
  const layerFilament = new Grow(f32, 256);
  const featureSeconds = new Float32Array(FEATURES.length);
  const featureFilament = new Float32Array(FEATURES.length);
  const toolFilament = new Float32Array(64);

  // Output.
  const ex = { start: new Grow(f32, 3 * 8192), end: new Grow(f32, 3 * 8192), shape: new Grow(f32, 2 * 8192), feature: new Grow(u8, 8192), tool: new Grow(u8, 8192), layer: new Grow(u32, 8192), order: new Grow(u32, 8192) };
  const tr = { start: new Grow(f32, 3 * 4096), end: new Grow(f32, 3 * 4096), layer: new Grow(u32, 4096), order: new Grow(u32, 4096) };
  const featureCounts = new Uint32Array(FEATURES.length);
  const tools = new Set<number>();
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  const info: GcodeInfo = { seconds: null, grams: null, filamentColours: [] };

  let carry = "";

  const height = () => {
    const h = layer >= 0 ? layerHeight.data[layer]! : 0;
    if (h > 0) return h;
    const below = layer > 0 ? layerZ.data[layer - 1]! : 0;
    const top = layer >= 0 ? layerZ.data[layer]! : z;
    return top - below > 0.01 ? top - below : 0.2;
  };

  function newLayer() {
    if (layer >= 0) layerMoves.data[layer] = order;
    layer += 1;
    order = 0;
    layerZ.push(z);
    layerHeight.push(0);
    layerMoves.push(0);
    layerSeconds.push(0);
    layerFilament.push(0);
  }

  /** Time and plastic for a move of `length` mm feeding `de` mm. */
  function spend(length: number, de: number, extruding: boolean) {
    if (layer < 0 || ended) return;
    const seconds = (length > 0 ? length : Math.abs(de)) / speed;
    layerSeconds.data[layer]! += seconds;
    if (extruding) featureSeconds[feature]! += seconds;
    if (de > 0) {
      layerFilament.data[layer]! += de;
      featureFilament[feature]! += de;
      toolFilament[tool]! += de;
    }
  }

  function feed(line: string) {
    const f = param(line, F);
    if (f > 0) speed = f / 60;
  }

  function segment(ax: number, ay: number, az: number, bx: number, by: number, bz: number, extruding: boolean) {
    if (layer < 0 || ended) return;
    if (extruding) {
      ex.start.reserve(3);
      ex.end.reserve(3);
      ex.shape.reserve(2);
      ex.start.push(ax), ex.start.push(ay), ex.start.push(az);
      ex.end.push(bx), ex.end.push(by), ex.end.push(bz);
      ex.shape.push(width), ex.shape.push(height());
      ex.feature.push(feature);
      ex.tool.push(tool);
      ex.layer.push(layer);
      ex.order.push(order);
      featureCounts[feature]! += 1;
      tools.add(tool);
      if (ax < min[0]) min[0] = ax;
      if (bx < min[0]) min[0] = bx;
      if (ay < min[1]) min[1] = ay;
      if (by < min[1]) min[1] = by;
      if (az < min[2]) min[2] = az;
      if (bz < min[2]) min[2] = bz;
      if (ax > max[0]) max[0] = ax;
      if (bx > max[0]) max[0] = bx;
      if (ay > max[1]) max[1] = ay;
      if (by > max[1]) max[1] = by;
      if (az > max[2]) max[2] = az;
      if (bz > max[2]) max[2] = bz;
    } else {
      tr.start.reserve(3);
      tr.end.reserve(3);
      tr.start.push(ax), tr.start.push(ay), tr.start.push(az);
      tr.end.push(bx), tr.end.push(by), tr.end.push(bz);
      tr.layer.push(layer);
      tr.order.push(order);
    }
    order += 1;
  }

  function move(line: string) {
    feed(line);
    const px = param(line, X);
    const py = param(line, Y);
    const pz = param(line, Z);
    const pe = param(line, E);
    const nx = Number.isNaN(px) ? x : absXYZ ? px : x + px;
    const ny = Number.isNaN(py) ? y : absXYZ ? py : y + py;
    const nz = Number.isNaN(pz) ? z : absXYZ ? pz : z + pz;
    const de = Number.isNaN(pe) ? 0 : absE ? pe - e : pe;
    if (!Number.isNaN(pe)) e = absE ? pe : e + pe;
    const dx = nx - x;
    const dy = ny - y;
    const dz = nz - z;
    const extruding = de > 1e-7 && dx * dx + dy * dy > 1e-10;
    if (dx * dx + dy * dy + dz * dz > 1e-10) segment(x, y, z, nx, ny, nz, extruding);
    spend(Math.sqrt(dx * dx + dy * dy + dz * dz), de, extruding);
    x = nx;
    y = ny;
    z = nz;
  }

  function arc(line: string, clockwise: boolean) {
    feed(line);
    const px = param(line, X);
    const py = param(line, Y);
    const pz = param(line, Z);
    const pe = param(line, E);
    const pi = param(line, I);
    const pj = param(line, J);
    const pr = param(line, R);
    const turns = param(line, P);
    const nx = Number.isNaN(px) ? x : absXYZ ? px : x + px;
    const ny = Number.isNaN(py) ? y : absXYZ ? py : y + py;
    const nz = Number.isNaN(pz) ? z : absXYZ ? pz : z + pz;
    const de = Number.isNaN(pe) ? 0 : absE ? pe - e : pe;
    if (!Number.isNaN(pe)) e = absE ? pe : e + pe;

    // The centre: from I and J, or from R.
    let cx: number;
    let cy: number;
    if (!Number.isNaN(pi) || !Number.isNaN(pj)) {
      cx = x + (Number.isNaN(pi) ? 0 : pi);
      cy = y + (Number.isNaN(pj) ? 0 : pj);
    } else if (!Number.isNaN(pr)) {
      const mx = (x + nx) / 2;
      const my = (y + ny) / 2;
      const hx = nx - x;
      const hy = ny - y;
      const half = Math.hypot(hx, hy) / 2;
      const r = Math.abs(pr);
      const off = Math.sqrt(Math.max(0, r * r - half * half));
      // Which side the centre is on: R < 0 means the long way round.
      const side = (clockwise ? -1 : 1) * (pr < 0 ? -1 : 1);
      const len = half * 2 || 1;
      cx = mx - (side * off * hy) / len;
      cy = my + (side * off * hx) / len;
    } else {
      // move() reads E again: put it back as it was.
      if (!Number.isNaN(pe)) e = absE ? e - de : e - pe;
      move(line);
      return;
    }

    const radius = Math.hypot(x - cx, y - cy);
    const a0 = Math.atan2(y - cy, x - cx);
    const a1 = Math.atan2(ny - cy, nx - cx);
    const closed = Math.abs(nx - x) < 1e-4 && Math.abs(ny - y) < 1e-4;
    const extra = Number.isNaN(turns) ? 0 : Math.max(0, Math.floor(turns));
    let sweep: number;
    if (closed) sweep = 2 * Math.PI * Math.max(1, extra);
    else {
      sweep = a1 - a0;
      if (!clockwise && sweep <= 0) sweep += 2 * Math.PI;
      if (clockwise && sweep >= 0) sweep -= 2 * Math.PI;
      sweep = Math.abs(sweep) + 2 * Math.PI * extra;
    }
    if (clockwise) sweep = -sweep;

    const length = Math.abs(sweep) * radius;
    const pieces = Math.max(1, Math.min(72, Math.ceil(Math.abs(sweep) / (Math.PI / 18)), Math.ceil(length / 0.25)));
    const extruding = de > 1e-7 && radius > 1e-6;
    spend(Math.hypot(length, nz - z), de, extruding);
    let ax = x;
    let ay = y;
    let az = z;
    for (let k = 1; k <= pieces; k += 1) {
      const t = k / pieces;
      const last = k === pieces;
      const bx = last ? nx : cx + radius * Math.cos(a0 + sweep * t);
      const by = last ? ny : cy + radius * Math.sin(a0 + sweep * t);
      const bz = z + (nz - z) * t;
      segment(ax, ay, az, bx, by, bz, extruding);
      ax = bx;
      ay = by;
      az = bz;
    }
    x = nx;
    y = ny;
    z = nz;
  }

  function comment(line: string) {
    // line starts with ';'. Bambu writes "; NAME: value"; Prusa and Orca ";NAME:value".
    const body = line.charCodeAt(1) === 32 ? line.slice(2) : line.slice(1);
    const colon = body.indexOf(":");
    const key = (colon >= 0 ? body.slice(0, colon) : body).trim();
    const value = colon >= 0 ? body.slice(colon + 1).trim() : "";
    switch (key) {
      case "CHANGE_LAYER":
      case "LAYER_CHANGE":
        if (!ended) newLayer();
        return;
      case "Z_HEIGHT":
      case "Z":
        if (layer >= 0) layerZ.data[layer] = parseFloat(value);
        return;
      case "LAYER_HEIGHT":
      case "HEIGHT":
        if (layer >= 0) layerHeight.data[layer] = parseFloat(value);
        return;
      case "FEATURE":
      case "TYPE":
        feature = featureId(value);
        return;
      case "LINE_WIDTH":
      case "WIDTH": {
        const w = parseFloat(value);
        if (w > 0) width = w;
        return;
      }
      case "MACHINE_END_GCODE_START":
      case "EXECUTABLE_BLOCK_END":
        ended = true;
        return;
    }
    // The header and settings, read once each.
    if (modelSeconds === null && /^model printing time/.test(body)) modelSeconds = durationOf(body.slice(body.indexOf(":") + 1).split(";")[0]!);
    if (info.seconds === null && /total estimated time/.test(body)) info.seconds = durationOf(body.slice(body.indexOf("total estimated time")));
    else if (info.seconds === null && /^estimated printing time/.test(body)) info.seconds = durationOf(body.slice(body.indexOf("=") + 1));
    else if (info.grams === null && /^total filament weight|^filament used \[g\]|^total filament used \[g\]/.test(body)) {
      const grams = body
        .slice(Math.max(body.indexOf(":"), body.indexOf("=")) + 1)
        .split(/[;,]/)
        .reduce((sum, v) => sum + (parseFloat(v) || 0), 0);
      if (grams > 0) info.grams = grams;
    } else if (info.filamentColours.length === 0 && /^filament_colou?r\s*=/.test(body)) {
      info.filamentColours = body
        .slice(body.indexOf("=") + 1)
        .split(/[;,]/)
        .map((s) => s.trim().replace(/^"|"$/g, ""))
        .filter((s) => /^#[0-9a-f]{6}/i.test(s))
        .map((s) => s.slice(0, 7));
    }
  }

  function line(raw: string) {
    let start = 0;
    while (start < raw.length && (raw.charCodeAt(start) === 32 || raw.charCodeAt(start) === 9)) start += 1;
    if (start >= raw.length) return;
    const first = raw.charCodeAt(start);
    if (first === 59 /* ; */) {
      comment(start ? raw.slice(start) : raw);
      return;
    }
    const semi = raw.indexOf(";", start);
    const text = raw.slice(start, semi >= 0 ? semi : raw.length).trimEnd();
    const head = text.charCodeAt(0);
    if (head === 71 /* G */ || head === 103) {
      const word = parseFloat(text.slice(1, nextSpace(text, 1)));
      if (word === 0 || word === 1) move(text);
      else if (word === 2 || word === 3) arc(text, word === 2);
      else if (word === 90) (absXYZ = true), eModeSet || (absE = true);
      else if (word === 91) (absXYZ = false), eModeSet || (absE = false);
      else if (word === 92) {
        const px = param(text, X);
        const py = param(text, Y);
        const pz = param(text, Z);
        const pe = param(text, E);
        if (!Number.isNaN(px)) x = px;
        if (!Number.isNaN(py)) y = py;
        if (!Number.isNaN(pz)) z = pz;
        if (!Number.isNaN(pe)) e = pe;
      }
    } else if (head === 77 /* M */ || head === 109) {
      const word = parseFloat(text.slice(1, nextSpace(text, 1)));
      if (word === 82) (absE = true), (eModeSet = true);
      else if (word === 73 && layer >= 0 && leftAtStart === null) {
        const r = param(text, R);
        if (r >= 0) leftAtStart = r;
      }
      else if (word === 83) (absE = false), (eModeSet = true);
    } else if (head === 84 /* T */ || head === 116) {
      const n = parseInt(text.slice(1), 10);
      // T255 / T1000 and the like are the printer's own codes, not filaments.
      if (n >= 0 && n < 64) tool = n;
    }
  }

  return {
    feed(text) {
      let from = 0;
      const all = carry ? carry + text : text;
      for (;;) {
        const nl = all.indexOf("\n", from);
        if (nl < 0) break;
        const end = nl > from && all.charCodeAt(nl - 1) === 13 ? nl - 1 : nl;
        line(all.slice(from, end));
        from = nl + 1;
      }
      carry = all.slice(from);
    },
    finish() {
      if (carry) line(carry);
      carry = "";
      if (layer >= 0) layerMoves.data[layer] = order;
      const count = ex.layer.length;
      // Feed rates alone leave out acceleration: fit the layers to the time the slicer gives them.
      const seconds = layerSeconds.done();
      const raw = seconds.reduce((a, b) => a + b, 0);
      const target = leftAtStart !== null && leftAtStart > 0 ? leftAtStart * 60 : (modelSeconds ?? info.seconds);
      if (target && raw > 0) {
        const k = target / raw;
        for (let i = 0; i < seconds.length; i += 1) seconds[i]! *= k;
        for (let i = 0; i < featureSeconds.length; i += 1) featureSeconds[i]! *= k;
      }
      return {
        extrusions: { count, start: ex.start.done(), end: ex.end.done(), shape: ex.shape.done(), feature: ex.feature.done(), tool: ex.tool.done(), layer: ex.layer.done(), order: ex.order.done() },
        travels: { count: tr.layer.length, start: tr.start.done(), end: tr.end.done(), layer: tr.layer.done(), order: tr.order.done() },
        layerZ: layerZ.done(),
        layerHeight: layerHeight.done(),
        layerMoves: layerMoves.done(),
        featureCounts,
        layerSeconds: seconds,
        layerFilament: layerFilament.done(),
        featureSeconds,
        featureFilament,
        toolFilament,
        tools: [...tools].sort((a, b) => a - b),
        bounds: count ? { min, max } : null,
        info,
      };
    },
  };
}

/** Parse a whole G-code text at once. */
export function parseGcode(text: string): Toolpaths {
  const parser = createParser();
  parser.feed(text);
  return parser.finish();
}

/** Every typed array in the result, to transfer from a worker without copying. */
export function buffersOf(t: Toolpaths): ArrayBuffer[] {
  const { extrusions: x, travels: v } = t;
  return [x.start, x.end, x.shape, x.feature, x.tool, x.layer, x.order, v.start, v.end, v.layer, v.order, t.layerZ, t.layerHeight, t.layerMoves, t.featureCounts, t.layerSeconds, t.layerFilament, t.featureSeconds, t.featureFilament, t.toolFilament].map((a) => a.buffer as ArrayBuffer);
}
