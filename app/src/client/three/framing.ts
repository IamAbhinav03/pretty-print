import { Vector3, type PerspectiveCamera } from "three";

import type { Bounds, Vec3 } from "@shared/geometry/types";

export const FOV = 30;

/**
 * Put the camera where the whole box just fits, looking from `direction`.
 * Exact for all eight corners, so nothing is cut off and nothing is tiny.
 */
export function frame(camera: PerspectiveCamera, box: Pick<Bounds, "min" | "max">, direction: Vec3, margin = 1.12): Vector3 {
  const target = new Vector3((box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2);
  const back = new Vector3(...direction).normalize();
  const right = new Vector3().crossVectors(new Vector3(0, 0, 1), back).normalize();
  const up = new Vector3().crossVectors(back, right);
  const tanV = Math.tan((camera.fov * Math.PI) / 360);
  const tanH = tanV * camera.aspect;
  let distance = 1;
  for (let i = 0; i < 8; i += 1) {
    const corner = new Vector3(i & 1 ? box.max[0] : box.min[0], i & 2 ? box.max[1] : box.min[1], i & 4 ? box.max[2] : box.min[2]).sub(target);
    distance = Math.max(distance, corner.dot(back) + (Math.abs(corner.dot(right)) * margin) / tanH, corner.dot(back) + (Math.abs(corner.dot(up)) * margin) / tanV);
  }
  camera.up.set(0, 0, 1);
  camera.position.copy(target).addScaledVector(back, distance);
  camera.near = Math.max(0.5, distance / 50);
  camera.far = distance * 20 + 1000;
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  return target;
}

/** From the front, a little to the right and above: how people hold a thing to look at it. */
export const MODEL_VIEW: Vec3 = [0.62, -1, 0.62];
/** Over the bed from the front. */
export const BED_VIEW: Vec3 = [0.12, -1, 1.15];
