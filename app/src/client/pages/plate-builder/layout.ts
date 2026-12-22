import { autoArrange, boundsProblem } from "@shared/geometry/arrange";
import { ensureBvh } from "@shared/geometry/bvh";
import { matrixOf, placeModel, quatFrom, rotatedBoundsCached, type PlacedTransform } from "@shared/geometry/placement";
import type { PlateRect, PrinterBed } from "@shared/geometry/printers";
import type { LoadedModel, Quat, Vec2 } from "@shared/geometry/types";
import { EMPTY_PAINT, type SupportPaint } from "@shared/geometry/paint";
import { Matrix4, Quaternion, Vector3 } from "three";

/*
 * What is on one plate, without any drawing. Everything is keyed by part:
 * every copy of a part has its own spot, and the copies of a part share how
 * it is turned and where supports are painted (the server keeps one paint
 * per part on a plate).
 */

export type Pose = { rotation: Quat; paint: SupportPaint };
/**
 * One physical copy on the bed. `n` is its copy number within the part (for
 * "copy 3"). `at` is the middle of its footprint, or null until a spot is
 * found. `from` is a matrix the server sent, turned into a spot once the
 * model has loaded.
 */
export type Copy = { id: string; partId: string; n: number; at: Vec2 | null; from?: number[] };
export type Layout = { poses: Record<string, Pose>; copies: Copy[] };

export type Models = Record<string, LoadedModel | undefined>;
export type Placed = { copy: Copy; model: LoadedModel; pose: Pose; transform: PlacedTransform };

const STRAIGHT: Quat = [0, 0, 0, 1];

export const copyId = (partId: string, n: number) => `${partId}#${n}`;

/** One entry per part: which copy numbers go on (or how many, numbered from 1), and optionally where they were. */
export type StartPart = { id: string; copies: number | number[]; paint?: SupportPaint; matrices?: number[][] };

export function startLayout(parts: StartPart[]): Layout {
  const numbers = (p: StartPart) => (typeof p.copies === "number" ? Array.from({ length: p.copies }, (_, k) => k + 1) : p.copies);
  return {
    poses: Object.fromEntries(parts.map((p) => [p.id, { rotation: STRAIGHT, paint: p.paint ?? EMPTY_PAINT }])),
    copies: parts.flatMap((p) => numbers(p).map((n, k): Copy => ({ id: copyId(p.id, n), partId: p.id, n, at: null, ...(p.matrices?.[k] ? { from: p.matrices[k] } : {}) }))),
  };
}

/** More copies of a part, after the ones already there. A part new to the plate starts straight and unpainted. */
export function addCopies(layout: Layout, partId: string, numbers: number[], paint: SupportPaint = EMPTY_PAINT): Layout {
  const have = new Set(layout.copies.map((c) => c.id));
  const more = numbers.filter((n) => !have.has(copyId(partId, n))).map((n): Copy => ({ id: copyId(partId, n), partId, n, at: null }));
  if (more.length === 0) return layout;
  const poses = layout.poses[partId] ? layout.poses : { ...layout.poses, [partId]: { rotation: STRAIGHT, paint } };
  return { poses, copies: [...layout.copies, ...more] };
}

/** Take these copies off. A part with no copies left goes with them. */
export function removeCopies(layout: Layout, ids: ReadonlySet<string> | readonly string[]): Layout {
  const gone = ids instanceof Set ? ids : new Set(ids);
  const copies = layout.copies.filter((c) => !gone.has(c.id));
  if (copies.length === layout.copies.length) return layout;
  const left = new Set(copies.map((c) => c.partId));
  return { poses: Object.fromEntries(Object.entries(layout.poses).filter(([id]) => left.has(id))), copies };
}

export const takeOff = (layout: Layout, partId: string): Layout => removeCopies(layout, layout.copies.filter((c) => c.partId === partId).map((c) => c.id));

/** The nearest spot where a footprint of this size is wholly on the bed. */
export function keepOnBed([x, y]: Vec2, [w, d]: readonly [number, number, ...number[]], bed: Pick<PrinterBed, "width" | "depth">): Vec2 {
  const fit = (v: number, size: number, length: number) => (size >= length ? length / 2 : Math.max(size / 2, Math.min(length - size / 2, v)));
  return [fit(x, w, bed.width), fit(y, d, bed.depth)];
}

/**
 * A matrix from the server (raw mesh → plate, see placementMatrix) as a turn
 * and a spot. The matrix is T · R · translate(−c), so T = t + R·c.
 */
export function fromMatrix(model: LoadedModel, matrix: number[]): { rotation: Quat; at: Vec2 } {
  const t = new Vector3();
  const q = new Quaternion();
  new Matrix4().fromArray(matrix).decompose(t, q, new Vector3());
  const rotation = quatFrom(q);
  const box = rotatedBoundsCached(model, rotation);
  const centre = new Vector3(...model.bounds.center).applyQuaternion(q);
  const at: Vec2 = [t.x + centre.x + box.center[0], t.y + centre.y + box.center[1]];
  return { rotation, at: [round(at[0]), round(at[1])] };
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Turn server matrices into turns and spots. A part takes the turn of its first copy. */
function restore(layout: Layout, models: Models): Layout {
  if (!layout.copies.some((c) => c.from)) return layout;
  const poses = { ...layout.poses };
  const turned = new Set<string>();
  const copies = layout.copies.map((c) => {
    const model = models[c.partId];
    if (!c.from || !model) return c;
    const { rotation, at } = fromMatrix(model, c.from);
    if (!turned.has(c.partId)) {
      turned.add(c.partId);
      poses[c.partId] = { ...poses[c.partId]!, rotation };
    }
    const { from: _done, ...rest } = c;
    return { ...rest, at };
  });
  return { poses, copies };
}

/** Spots for every copy that has none, leaving the others alone. Copies that do not fit wait beside the bed. */
export function findSpots(layout: Layout, models: Models, bed: PrinterBed): Record<string, Vec2> {
  const size = (c: Copy) => rotatedBoundsCached(models[c.partId]!, layout.poses[c.partId]!.rotation).size;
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
  if (layout.copies.some((c) => !models[c.partId])) return layout;
  const restored = restore(layout, models);
  if (restored.copies.every((c) => c.at)) return restored;
  const spots = findSpots(restored, models, bed);
  return { ...restored, copies: restored.copies.map((c) => (c.at ? c : { ...c, at: spots[c.id]! })) };
}

export const moveTo = (layout: Layout, id: string, at: Vec2): Layout => ({ ...layout, copies: layout.copies.map((c) => (c.id === id ? { ...c, at } : c)) });

/** Forget every spot, so `settle` lays the whole plate out again. */
export const tidy = (layout: Layout): Layout => ({ ...layout, copies: layout.copies.map((c) => ({ ...c, at: null })) });

/**
 * The same plate on another bed: everything slides back onto it, and only
 * what then sticks out or runs into something gets a new spot.
 */
export function refit(layout: Layout, models: Models, bed: PrinterBed): Layout {
  if (layout.copies.some((c) => !models[c.partId] || !c.at)) return settle(layout, models, bed);
  const slid: Layout = {
    ...layout,
    copies: layout.copies.map((c) => ({ ...c, at: keepOnBed(c.at!, rotatedBoundsCached(models[c.partId]!, layout.poses[c.partId]!.rotation).size, bed) })),
  };
  const wrong = troubles(placeAll(slid, models), bed);
  if (wrong.size === 0) return slid;
  return settle({ ...slid, copies: slid.copies.map((c) => (wrong.has(c.id) ? { ...c, at: null } : c)) }, models, bed);
}

/**
 * Turn all copies of a part. Each keeps its spot if it can: a new footprint
 * may stick out over the edge (slide it back) or into a neighbour (find a new
 * spot).
 */
export function turn(layout: Layout, partId: string, rotation: Quat, models: Models, bed: PrinterBed): Layout {
  const model = models[partId];
  const pose = layout.poses[partId];
  if (!model || !pose) return layout;
  const { size } = rotatedBoundsCached(model, rotation);
  const turned: Layout = {
    poses: { ...layout.poses, [partId]: { ...pose, rotation } },
    copies: layout.copies.map((c) => (c.partId === partId && c.at ? { ...c, at: keepOnBed(c.at, size, bed) } : c)),
  };
  const wrong = troubles(placeAll(turned, models), bed);
  return settle({ ...turned, copies: turned.copies.map((c) => (c.partId === partId && wrong.has(c.id) ? { ...c, at: null } : c)) }, models, bed);
}

export function placeAll(layout: Layout, models: Models): Placed[] {
  return layout.copies.flatMap((copy) => {
    const model = models[copy.partId];
    const pose = layout.poses[copy.partId];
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

/** What each trouble is called next to a copy: never colour alone. */
export const TROUBLE_WORD: Record<Trouble, string> = { off: "Doesn't fit", tall: "Too tall", bump: "Touching" };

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

/** The copies that cannot print where they are, whatever is done to their neighbours. */
export const misfits = (trouble: Map<string, Trouble>) => [...trouble].filter(([, t]) => t !== "bump").map(([id]) => id);

/** Why it cannot be sliced yet, in words, or null when it can. */
export function whyNot(trouble: Map<string, Trouble>, printer: string): string | null {
  const count = (kind: Trouble) => [...trouble.values()].filter((t) => t === kind).length;
  const off = count("off");
  if (off) return off === 1 ? "One object does not fit on the bed. Move it, or remove it." : `${off} objects do not fit on the bed. Move them, or remove them.`;
  if (count("tall")) return `Something is too tall for the ${printer}. Lay it flat or use the other printer.`;
  if (count("bump")) return "Some objects are touching. Drag them apart, or auto-arrange.";
  return null;
}
