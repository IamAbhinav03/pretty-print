import { autoArrange, boundsProblem } from "@shared/geometry/arrange";
import { ensureBvh } from "@shared/geometry/bvh";
import { matrixOf, placeModel, rotatedBoundsCached, type PlacedTransform } from "@shared/geometry/placement";
import type { PlateRect, PrinterBed } from "@shared/geometry/printers";
import type { LoadedModel, Quat, Vec2 } from "@shared/geometry/types";
import type { SupportPaint } from "@shared/geometry/paint";
import { Matrix4 } from "three";

/*
 * What is on the plate, without any drawing: every copy has its own spot;
 * the copies of a job share how it is turned and where supports are painted.
 */

export type Pose = { rotation: Quat; paint: SupportPaint };
/** One thing on the bed. `at` is the middle of its footprint, or null until a spot is found. */
export type Copy = { id: string; jobId: number; at: Vec2 | null };
export type Layout = { poses: Record<number, Pose>; copies: Copy[] };

export type Models = Record<number, LoadedModel | undefined>;
export type Placed = { copy: Copy; model: LoadedModel; pose: Pose; transform: PlacedTransform };

const STRAIGHT: Quat = [0, 0, 0, 1];

export function startLayout(jobs: Array<{ id: number; copies: number }>): Layout {
  return {
    poses: Object.fromEntries(jobs.map((j) => [j.id, { rotation: STRAIGHT, paint: { enforce: [], block: [] } }])),
    copies: jobs.flatMap((j) => Array.from({ length: j.copies }, (_, k) => ({ id: `${j.id}-${k}`, jobId: j.id, at: null }))),
  };
}

/** More or fewer copies of one job. The ones already placed stay put; the last ones go first. */
export function setCopies(layout: Layout, jobId: number, count: number): Layout {
  const mine = layout.copies.filter((c) => c.jobId === jobId);
  if (count === mine.length) return layout;
  if (count < mine.length) {
    const gone = new Set(mine.slice(count).map((c) => c.id));
    return { ...layout, copies: layout.copies.filter((c) => !gone.has(c.id)) };
  }
  const highest = Math.max(-1, ...mine.map((c) => Number(c.id.split("-")[1])));
  const more = Array.from({ length: count - mine.length }, (_, k): Copy => ({ id: `${jobId}-${highest + 1 + k}`, jobId, at: null }));
  return { ...layout, copies: [...layout.copies, ...more] };
}

/** The nearest spot where a footprint of this size is wholly on the bed. */
export function keepOnBed([x, y]: Vec2, [w, d]: readonly [number, number, ...number[]], bed: Pick<PrinterBed, "width" | "depth">): Vec2 {
  const fit = (v: number, size: number, length: number) => (size >= length ? length / 2 : Math.max(size / 2, Math.min(length - size / 2, v)));
  return [fit(x, w, bed.width), fit(y, d, bed.depth)];
}

/** Spots for every copy that has none, leaving the others alone. Copies that do not fit wait beside the bed. */
export function findSpots(layout: Layout, models: Models, bed: PrinterBed): Record<string, Vec2> {
  const size = (c: Copy) => rotatedBoundsCached(models[c.jobId]!, layout.poses[c.jobId]!.rotation).size;
  const taken = layout.copies
    .filter((c) => c.at)
    .map((c): PlateRect => {
      const [w, d] = size(c);
      const [x, y] = c.at!;
      return [x - w / 2, y - d / 2, x + w / 2, y + d / 2];
    });
  const loose = layout.copies.filter((c) => !c.at).map((c) => ({ id: c.id, size: [size(c)[0], size(c)[1]] as Vec2 }));
  if (loose.length === 0) return {};
  return autoArrange(loose, bed, 6, taken).positions;
}

/** Give every copy without a spot one. Does nothing until all the models have loaded. */
export function settle(layout: Layout, models: Models, bed: PrinterBed): Layout {
  if (layout.copies.every((c) => c.at) || layout.copies.some((c) => !models[c.jobId])) return layout;
  const spots = findSpots(layout, models, bed);
  return { ...layout, copies: layout.copies.map((c) => (c.at ? c : { ...c, at: spots[c.id]! })) };
}

export const moveTo = (layout: Layout, id: string, at: Vec2): Layout => ({ ...layout, copies: layout.copies.map((c) => (c.id === id ? { ...c, at } : c)) });

/** Forget every spot, so `settle` lays the whole plate out again. */
export const tidy = (layout: Layout): Layout => ({ ...layout, copies: layout.copies.map((c) => ({ ...c, at: null })) });

/**
 * Turn all copies of a job. Each keeps its spot if it can: a new footprint
 * may stick out over the edge (slide it back) or into a neighbour (find a new
 * spot).
 */
export function turn(layout: Layout, jobId: number, rotation: Quat, models: Models, bed: PrinterBed): Layout {
  const model = models[jobId];
  const pose = layout.poses[jobId];
  if (!model || !pose) return layout;
  const { size } = rotatedBoundsCached(model, rotation);
  const turned: Layout = {
    poses: { ...layout.poses, [jobId]: { ...pose, rotation } },
    copies: layout.copies.map((c) => (c.jobId === jobId && c.at ? { ...c, at: keepOnBed(c.at, size, bed) } : c)),
  };
  const wrong = troubles(placeAll(turned, models), bed);
  return settle({ ...turned, copies: turned.copies.map((c) => (c.jobId === jobId && wrong.has(c.id) ? { ...c, at: null } : c)) }, models, bed);
}

export function takeOff(layout: Layout, jobId: number): Layout {
  const { [jobId]: _gone, ...poses } = layout.poses;
  return { poses, copies: layout.copies.filter((c) => c.jobId !== jobId) };
}

export function placeAll(layout: Layout, models: Models): Placed[] {
  return layout.copies.flatMap((copy) => {
    const model = models[copy.jobId];
    const pose = layout.poses[copy.jobId];
    if (!model || !pose || !copy.at) return [];
    return [{ copy, model, pose, transform: placeModel(model, { rotation: pose.rotation, position: copy.at }) }];
  });
}

/** Do two placed models really run into each other? Boxes first, then the shapes themselves. */
export function collide(a: Placed, b: Placed): boolean {
  const [p, q] = [a.transform.world, b.transform.world];
  if (p.max[0] <= q.min[0] || q.max[0] <= p.min[0] || p.max[1] <= q.min[1] || q.max[1] <= p.min[1]) return false;
  ensureBvh(a.model.geometry);
  ensureBvh(b.model.geometry);
  const toA = new Matrix4().fromArray(matrixOf(a.transform)).invert().multiply(new Matrix4().fromArray(matrixOf(b.transform)));
  return a.model.geometry.boundsTree!.intersectsGeometry(b.model.geometry, toA);
}

export type Trouble = "off" | "tall" | "bump";

/** What is wrong, per copy. Empty when the plate can be printed. */
export function troubles(placed: Placed[], bed: PrinterBed): Map<string, Trouble> {
  const out = new Map<string, Trouble>();
  for (const item of placed) {
    const problem = boundsProblem(item.transform.world, bed);
    if (problem) out.set(item.copy.id, problem === "too-tall" ? "tall" : "off");
  }
  for (let i = 0; i < placed.length; i += 1) {
    for (let j = i + 1; j < placed.length; j += 1) {
      if (!collide(placed[i]!, placed[j]!)) continue;
      for (const { copy } of [placed[i]!, placed[j]!]) if (!out.has(copy.id)) out.set(copy.id, "bump");
    }
  }
  return out;
}

/** Why it cannot be sliced yet, in words, or null when it can. */
export function whyNot(trouble: Map<string, Trouble>, printer: string): string | null {
  const count = (kind: Trouble) => [...trouble.values()].filter((t) => t === kind).length;
  const off = count("off");
  if (off) return off === 1 ? "One print does not fit on the bed. Move it, or print fewer." : `${off} prints do not fit on the bed. Move them, or print fewer.`;
  if (count("tall")) return `Something is too tall for the ${printer}. Lay it flat or use the other printer.`;
  if (count("bump")) return "The red prints are touching. Drag them apart.";
  return null;
}
