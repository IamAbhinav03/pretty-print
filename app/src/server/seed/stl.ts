/*
 * Tiny solid modelling for the demo models: boxes, extruded outlines and
 * turned (lathed) shapes, written out as binary STL. Every builder returns
 * triangles wound counter-clockwise seen from outside, so normals point out.
 * Pieces of one model may overlap; the slicer joins them.
 */

export type V3 = [number, number, number];
export type Tri = [V3, V3, V3];
type V2 = [number, number];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const same = (a: V3, b: V3) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9 && Math.abs(a[2] - b[2]) < 1e-9;

function pushTri(out: Tri[], a: V3, b: V3, c: V3) {
  if (same(a, b) || same(b, c) || same(a, c)) return;
  out.push([a, b, c]);
}

/** An axis-aligned box. */
export function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Tri[] {
  const out: Tri[] = [];
  const p = (x: number, y: number, z: number): V3 => [x, y, z];
  const quad = (a: V3, b: V3, c: V3, d: V3) => {
    pushTri(out, a, b, c);
    pushTri(out, a, c, d);
  };
  quad(p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), p(x1, y0, z0)); // bottom
  quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)); // top
  quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1)); // front
  quad(p(x1, y1, z0), p(x0, y1, z0), p(x0, y1, z1), p(x1, y1, z1)); // back
  quad(p(x0, y1, z0), p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1)); // left
  quad(p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1)); // right
  return out;
}

const area2 = (poly: V2[]) => poly.reduce((s, [x, y], i) => {
  const [nx, ny] = poly[(i + 1) % poly.length]!;
  return s + x * ny - nx * y;
}, 0);

function inTriangle(p: V2, a: V2, b: V2, c: V2) {
  const s = (u: V2, v: V2, w: V2) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
  const eq = (u: V2, v: V2) => Math.abs(u[0] - v[0]) < 1e-9 && Math.abs(u[1] - v[1]) < 1e-9;
  // A vertex at one of the corners does not block; one on an edge does.
  if (eq(p, a) || eq(p, b) || eq(p, c)) return false;
  return s(p, a, b) >= -1e-9 && s(p, b, c) >= -1e-9 && s(p, c, a) >= -1e-9;
}

/** Ear clipping for a simple counter-clockwise polygon: index triples. */
function triangulate(poly: V2[]): Array<[number, number, number]> {
  const idx = poly.map((_, i) => i);
  const out: Array<[number, number, number]> = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 10_000) {
    let clipped = false;
    for (let i = 0; i < idx.length; i += 1) {
      const ia = idx[(i + idx.length - 1) % idx.length]!;
      const ib = idx[i]!;
      const ic = idx[(i + 1) % idx.length]!;
      const [a, b, c] = [poly[ia]!, poly[ib]!, poly[ic]!];
      const convex = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-12;
      if (!convex) continue;
      const blocked = idx.some((j) => j !== ia && j !== ib && j !== ic && inTriangle(poly[j]!, a, b, c));
      if (blocked) continue;
      out.push([ia, ib, ic]);
      idx.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) {
      // Only straight runs left: drop a vertex that sits on a straight line.
      const flat = idx.findIndex((ib, i) => {
        const a = poly[idx[(i + idx.length - 1) % idx.length]!]!;
        const b = poly[ib]!;
        const c = poly[idx[(i + 1) % idx.length]!]!;
        return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) <= 1e-9;
      });
      if (flat < 0) break;
      idx.splice(flat, 1);
    }
  }
  if (idx.length === 3) out.push([idx[0]!, idx[1]!, idx[2]!]);
  return out;
}

/** A flat outline (x, y) pulled up from z0 to z1. Either winding is fine. */
export function extrude(outline: V2[], z0: number, z1: number): Tri[] {
  const poly = area2(outline) < 0 ? [...outline].reverse() : outline;
  const out: Tri[] = [];
  for (const [a, b, c] of triangulate(poly)) {
    const [pa, pb, pc] = [poly[a]!, poly[b]!, poly[c]!];
    pushTri(out, [pa[0], pa[1], z1], [pb[0], pb[1], z1], [pc[0], pc[1], z1]);
    pushTri(out, [pa[0], pa[1], z0], [pc[0], pc[1], z0], [pb[0], pb[1], z0]);
  }
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const a: V3 = [p[0], p[1], z0];
    const b: V3 = [q[0], q[1], z0];
    const c: V3 = [q[0], q[1], z1];
    const d: V3 = [p[0], p[1], z1];
    pushTri(out, a, b, c);
    pushTri(out, a, c, d);
  });
  return out;
}

/**
 * A profile of (radius, z) points, bottom to top, turned about the Z axis.
 * Start and end on the axis (radius 0) for a closed solid.
 */
export function lathe(profile: V2[], segments = 48): Tri[] {
  const out: Tri[] = [];
  const at = (i: number, j: number): V3 => {
    const [r, z] = profile[i]!;
    const a = ((j % segments) / segments) * Math.PI * 2;
    return [r * Math.cos(a), r * Math.sin(a), z];
  };
  for (let i = 0; i < profile.length - 1; i += 1) {
    for (let j = 0; j < segments; j += 1) {
      const a = at(i, j);
      const b = at(i, j + 1);
      const c = at(i + 1, j + 1);
      const d = at(i + 1, j);
      pushTri(out, a, b, c);
      pushTri(out, a, c, d);
    }
  }
  return out;
}

export const cylinder = (r: number, h: number, z0 = 0, segments = 48) =>
  lathe(
    [
      [0, z0],
      [r, z0],
      [r, z0 + h],
      [0, z0 + h],
    ],
    segments,
  );

/** Move, turn or scale every point. A mirror flips triangles back to outward. */
export function mapPoints(tris: Tri[], fn: (p: V3) => V3, mirrored = false): Tri[] {
  return tris.map(([a, b, c]) => (mirrored ? [fn(a), fn(c), fn(b)] : [fn(a), fn(b), fn(c)]));
}

export const translate = (tris: Tri[], [dx, dy, dz]: V3) => mapPoints(tris, ([x, y, z]) => [x + dx, y + dy, z + dz]);

export const rotateZ = (tris: Tri[], angle: number) => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return mapPoints(tris, ([x, y, z]) => [x * c - y * s, x * s + y * c, z]);
};

/** Stand an outline drawn in (x, y) up so its y becomes height: a turn about X. */
export const standUp = (tris: Tri[]) => mapPoints(tris, ([x, y, z]) => [x, -z, y]);

export type Bounds = { min: V3; max: V3 };

export function boundsOf(tris: Tri[]): Bounds {
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const t of tris)
    for (const p of t)
      for (let k = 0; k < 3; k += 1) {
        min[k] = Math.min(min[k]!, p[k]!);
        max[k] = Math.max(max[k]!, p[k]!);
      }
  return { min, max };
}

/** Centre on the bed's origin in X and Y, and sit on z = 0. */
export function sitOnBed(tris: Tri[]): Tri[] {
  const { min, max } = boundsOf(tris);
  return translate(tris, [-(min[0] + max[0]) / 2, -(min[1] + max[1]) / 2, -min[2]]);
}

/** Signed volume in mm³: positive when every triangle faces out. */
export function volumeOf(tris: Tri[]): number {
  let v = 0;
  for (const [a, b, c] of tris) v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  return v / 6;
}

/** Binary STL. */
export function toStl(tris: Tri[], name = "pretty-print demo"): Uint8Array {
  const buf = new ArrayBuffer(84 + tris.length * 50);
  const view = new DataView(buf);
  const header = new TextEncoder().encode(name.slice(0, 79));
  new Uint8Array(buf, 0, 80).set(header);
  view.setUint32(80, tris.length, true);
  let o = 84;
  for (const [a, b, c] of tris) {
    const n = cross(sub(b, a), sub(c, a));
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    for (const v of [[n[0] / len, n[1] / len, n[2] / len] as V3, a, b, c]) {
      view.setFloat32(o, v[0], true);
      view.setFloat32(o + 4, v[1], true);
      view.setFloat32(o + 8, v[2], true);
      o += 12;
    }
    view.setUint16(o, 0, true);
    o += 2;
  }
  return new Uint8Array(buf);
}
