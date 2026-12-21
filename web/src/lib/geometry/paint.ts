import type { BufferGeometry } from "three";
import type { Vec3 } from "./types";

/*
 * Support painting, one whole triangle at a time. A model's paint is a byte
 * per triangle (in the file's triangle order): 0 nothing, 1 enforce, 2 block.
 * A triangle holds one state, so painting block over enforce replaces it; when
 * arrays from elsewhere list a triangle in both, block wins.
 */

export const PAINT_NONE = 0;
export const PAINT_ENFORCE = 1;
export const PAINT_BLOCK = 2;

export type SupportPaint = { enforce: number[]; block: number[] };
export type PaintBrush = "enforce" | "block" | "erase";

export const EMPTY_PAINT: SupportPaint = { enforce: [], block: [] };

const VALUE: Record<PaintBrush, number> = { enforce: PAINT_ENFORCE, block: PAINT_BLOCK, erase: PAINT_NONE };
export const brushValue = (brush: PaintBrush) => VALUE[brush];

/** Index lists to a byte per triangle. Out-of-range indices are dropped; block wins. */
export function paintToMask(paint: SupportPaint | undefined, triangleCount: number): Uint8Array {
  const mask = new Uint8Array(triangleCount);
  if (!paint) return mask;
  for (const t of paint.enforce) if (t >= 0 && t < triangleCount) mask[t] = PAINT_ENFORCE;
  for (const t of paint.block) if (t >= 0 && t < triangleCount) mask[t] = PAINT_BLOCK;
  return mask;
}

/** A byte per triangle back to sorted index lists. */
export function maskToPaint(mask: Uint8Array): SupportPaint {
  const enforce: number[] = [];
  const block: number[] = [];
  for (let t = 0; t < mask.length; t += 1) {
    if (mask[t] === PAINT_ENFORCE) enforce.push(t);
    else if (mask[t] === PAINT_BLOCK) block.push(t);
  }
  return { enforce, block };
}

const centroidCache = new WeakMap<BufferGeometry, Float32Array>();

/** Triangle centroids, cached per geometry. */
export function centroids(geometry: BufferGeometry): Float32Array {
  let out = centroidCache.get(geometry);
  if (out) return out;
  const p = geometry.getAttribute("position").array;
  const count = Math.floor(p.length / 9);
  out = new Float32Array(count * 3);
  for (let t = 0; t < count; t += 1) {
    const i = t * 9;
    out[t * 3] = (p[i] + p[i + 3] + p[i + 6]) / 3;
    out[t * 3 + 1] = (p[i + 1] + p[i + 4] + p[i + 7]) / 3;
    out[t * 3 + 2] = (p[i + 2] + p[i + 5] + p[i + 8]) / 3;
  }
  centroidCache.set(geometry, out);
  return out;
}

/**
 * Paint a sphere brush into the mask. Covers the triangle under the pointer and
 * every triangle whose centroid lies within `radius` of `centre`, skipping
 * those facing away from `eye` (so it doesn't paint through thin walls).
 * `centre` and `eye` are in raw mesh coordinates. Returns true if anything changed.
 */
export function paintSphere(
  geometry: BufferGeometry,
  mask: Uint8Array,
  value: number,
  hitTriangle: number,
  centre: Vec3,
  radius: number,
  eye: Vec3 | null,
): boolean {
  const p = geometry.getAttribute("position").array;
  const c = centroids(geometry);
  const r2 = radius * radius;
  const [hx, hy, hz] = centre;
  let changed = false;
  if (hitTriangle >= 0 && hitTriangle < mask.length && mask[hitTriangle] !== value) {
    mask[hitTriangle] = value;
    changed = true;
  }
  for (let t = 0; t < mask.length; t += 1) {
    if (mask[t] === value) continue;
    const dx = c[t * 3] - hx;
    const dy = c[t * 3 + 1] - hy;
    const dz = c[t * 3 + 2] - hz;
    if (dx * dx + dy * dy + dz * dz > r2) continue;
    if (eye) {
      const i = t * 9;
      const ux = p[i + 3] - p[i];
      const uy = p[i + 4] - p[i + 1];
      const uz = p[i + 5] - p[i + 2];
      const vx = p[i + 6] - p[i];
      const vy = p[i + 7] - p[i + 1];
      const vz = p[i + 8] - p[i + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      if (nx * (eye[0] - c[t * 3]) + ny * (eye[1] - c[t * 3 + 1]) + nz * (eye[2] - c[t * 3 + 2]) <= 0) continue;
    }
    mask[t] = value;
    changed = true;
  }
  return changed;
}

/** Positions of the triangles whose mask equals `value`, for an overlay mesh. */
export function paintedPositions(geometry: BufferGeometry, mask: Uint8Array, value: number): Float32Array {
  const p = geometry.getAttribute("position").array;
  let count = 0;
  for (let t = 0; t < mask.length; t += 1) if (mask[t] === value) count += 1;
  const out = new Float32Array(count * 9);
  let o = 0;
  for (let t = 0; t < mask.length; t += 1) {
    if (mask[t] !== value) continue;
    for (let k = 0; k < 9; k += 1) out[o + k] = p[t * 9 + k];
    o += 9;
  }
  return out;
}

/** Count painted triangles. */
export function paintCounts(mask: Uint8Array): { enforce: number; block: number } {
  let enforce = 0;
  let block = 0;
  for (let t = 0; t < mask.length; t += 1) {
    if (mask[t] === PAINT_ENFORCE) enforce += 1;
    else if (mask[t] === PAINT_BLOCK) block += 1;
  }
  return { enforce, block };
}
