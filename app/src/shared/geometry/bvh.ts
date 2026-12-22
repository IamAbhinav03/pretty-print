import { MeshBVH, acceleratedRaycast } from "three-mesh-bvh";
import type { BufferGeometry } from "three";

/*
 * Fast picking for big meshes. The BVH is built "indirect": it keeps its own
 * triangle order and never adds or reorders an index on the geometry, so a
 * hit's faceIndex is still the file's triangle index (what support paint uses).
 *
 * three-mesh-bvh comes in through @react-three/drei.
 */

/** Build the BVH for a geometry once (it is cached on the geometry, which the load cache shares). */
export function ensureBvh(geometry: BufferGeometry): void {
  if (geometry.boundsTree) return;
  // `indirect` is in 0.8's runtime but missing from its type definitions.
  const options: Record<string, unknown> = { indirect: true };
  geometry.boundsTree = new MeshBVH(geometry, options);
}

/** Give a mesh this as its `raycast` to use the BVH (it falls back to three's when there is none). */
export const fastRaycast = acceleratedRaycast;
