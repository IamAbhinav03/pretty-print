import { Vector3, type PerspectiveCamera } from "three";

import type { Bounds, Vec3 } from "@shared/geometry/types";

export const FOV = 30;

type Box = Pick<Bounds, "min" | "max">;

/**
 * Put the camera where the box (or every one of several) just fits, looking
 * from `direction`. Exact for all their corners, so nothing is cut off and
 * nothing is tiny.
 * Returns the point it looks at: the spot that leaves equal room all round,
 * or with `onAxis` the middle of the box, for models that spin.
 */
export function frame(camera: PerspectiveCamera, boxes: Box | Box[], direction: Vec3, margin = 1.12, onAxis = false): Vector3 {
  const all = Array.isArray(boxes) ? boxes : [boxes];
  const middle = (axis: 0 | 1 | 2) => (Math.min(...all.map((b) => b.min[axis])) + Math.max(...all.map((b) => b.max[axis]))) / 2;
  const target = new Vector3(middle(0), middle(1), middle(2));
  const back = new Vector3(...direction).normalize();
  const right = new Vector3().crossVectors(new Vector3(0, 0, 1), back).normalize();
  const up = new Vector3().crossVectors(back, right);
  const corners = all.flatMap(({ min, max }) => Array.from({ length: 8 }, (_, i) => new Vector3(i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]).sub(target)));
  const tall = Math.tan((camera.fov * Math.PI) / 360) / margin;

  // Along one screen direction: how far each side reaches, counting that nearer corners look bigger.
  const reach = (axis: Vector3, tan: number) => {
    const far = Math.max(...corners.map((c) => c.dot(axis) + tan * c.dot(back)));
    const near = Math.max(...corners.map((c) => tan * c.dot(back) - c.dot(axis)));
    return onAxis ? { distance: Math.max(far, near) / tan, shift: 0 } : { distance: (far + near) / (2 * tan), shift: (far - near) / 2 };
  };
  const across = reach(right, tall * camera.aspect);
  const upright = reach(up, tall);
  const distance = Math.max(1, across.distance, upright.distance, ...corners.map((c) => c.dot(back) + 1));
  target.addScaledVector(right, across.shift).addScaledVector(up, upright.shift);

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
