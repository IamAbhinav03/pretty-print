import type { BufferGeometry } from "three";
import type { Bounds, LoadedModel, ModelPart, Vec3 } from "./types";

/** The bbox of a flat xyz array (every 3 numbers one point). */
export function boundsOfPositions(array: ArrayLike<number>): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < array.length; i += 3) {
    const x = array[i];
    const y = array[i + 1];
    const z = array[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  if (minX === Infinity) return boundsFrom([0, 0, 0], [0, 0, 0]);
  return boundsFrom([minX, minY, minZ], [maxX, maxY, maxZ]);
}

export function boundsFrom(min: Vec3, max: Vec3): Bounds {
  return {
    min,
    max,
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
  };
}

/** Flat normals, a bbox and a bounding sphere: the last step for either loader. */
export function finishGeometry(geometry: BufferGeometry, parts: ModelPart[]): LoadedModel {
  if (geometry.index) throw new Error("finishGeometry wants non-indexed geometry");
  geometry.deleteAttribute("normal");
  // Non-indexed, so this gives every vertex its face's normal: flat shading.
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const position = geometry.getAttribute("position");
  const triangleCount = Math.floor(position.count / 3);
  return {
    geometry,
    triangleCount,
    bounds: boundsOfPositions(position.array),
    parts,
  };
}
