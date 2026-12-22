import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { finishGeometry } from "./finish";
import type { LoadedModel } from "./types";

/**
 * Parse an STL (binary or ASCII) into a LoadedModel.
 *
 * Triangle order: triangle i of the geometry is facet i of the file, exactly.
 * STL has no units; like the slicer, we read it as millimetres. The file's own
 * normals are dropped and flat normals recomputed from the winding, which is
 * what the slicer trusts too.
 */
export function parseStl(data: ArrayBuffer): LoadedModel {
  let geometry;
  try {
    geometry = new STLLoader().parse(data);
  } catch {
    throw new Error("That file doesn't read as an STL.");
  }
  const position = geometry.getAttribute("position");
  if (!position || position.count < 3) {
    geometry.dispose();
    throw new Error("That STL has no triangles in it.");
  }
  // Colour STLs carry a per-face colour attribute; the viewer paints in the wish colour instead.
  geometry.deleteAttribute("color");
  const triangleCount = Math.floor(position.count / 3);
  return finishGeometry(geometry, [
    { objectId: "0", path: "", buildItem: 0, triangleStart: 0, triangleCount },
  ]);
}
