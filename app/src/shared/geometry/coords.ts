/**
 * THE coordinate conversion, documented once.
 *
 * Slicer space (Bambu Studio, the CLI, STL and 3MF files, everything we store):
 *   X right, Y toward the back of the plate, Z up, millimetres, right-handed.
 *   The plate's front-left corner is (0, 0, 0).
 *
 * three.js defaults to Y up. Rather than rotating every mesh, the viewer draws
 * slicer coordinates as they are and turns the world instead: the camera's (and
 * the orbit controls') up vector is +Z (`SCENE_UP`). That keeps one number for
 * one place: a vertex, a placement or a gizmo axis means the same thing in the
 * file, in the database and on screen, and the gizmo colours line up with the
 * slicer's (X red, Y green, Z blue and vertical).
 *
 * If something ever needs three's own Y-up frame (an exporter, a GLTF), use
 * `slicerToYUp` / `yUpToSlicer`: slicer (x, y, z) is three (x, z, -y), which is
 * a -90° turn about X.
 */
import type { Vec3 } from "./types";

/** The up vector of the viewer's camera and controls. */
export const SCENE_UP: Vec3 = [0, 0, 1];

/** Euler angles (radians, XYZ) that carry slicer space into three's Y-up frame. */
export const SLICER_TO_Y_UP_EULER: Vec3 = [-Math.PI / 2, 0, 0];

/** A slicer-space point in three's default Y-up frame. */
export function slicerToYUp([x, y, z]: Vec3): Vec3 {
  return [x, z, -y];
}

/** A point in three's default Y-up frame, back in slicer space. */
export function yUpToSlicer([x, y, z]: Vec3): Vec3 {
  return [x, -z, y];
}
