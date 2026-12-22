import { Box3, Matrix4, Mesh } from "three";

import { request } from "@client/lib/data";
import { drawPlate } from "@client/three/picture";
import type { PlateDetail } from "@shared/api";
import { autoArrange } from "@shared/geometry/arrange";
import { loadModel } from "@shared/geometry/load";
import { PRINTER_BEDS } from "@shared/geometry/printers";
import { copyMatrices } from "@shared/print-settings";

export type Thing = Parameters<typeof drawPlate>[1][number] & { matrix: number[] };

/** Draw a plate from its real models. Heavy (three.js): import it only when a picture is missing. */
export async function drawPlateOf(id: number): Promise<Blob> {
  const plate = await request<PlateDetail>(`/plates/${id}`);
  return drawPlate(plate.printer.bed, await thingsOn(plate));
}

/** Every copy on a plate and where it goes. */
export async function thingsOn(plate: PlateDetail): Promise<Thing[]> {
  const groups = await Promise.all(
    plate.placements.map(async ({ jobId, copies, placement }) => ({
      model: await loadModel(`/api/jobs/${jobId}/mesh`, "stl"),
      colour: plate.colourHex,
      copies,
      matrices: copyMatrices(placement),
    })),
  );
  return plate.exact
    ? groups.flatMap(({ matrices, model, colour }) => matrices.map((matrix) => ({ model, colour, matrix })))
    : spread(
        groups.flatMap(({ copies, matrices, model, colour }) => Array.from({ length: copies }, () => ({ model, colour, matrix: matrices[0] }))),
        plate.printer.bed,
      );
}

/** Older plates know how a print is turned, not where each copy went. Lay them out the way the slicer would. */
function spread(things: Array<Omit<Thing, "matrix"> & { matrix?: number[] }>, bed: keyof typeof PRINTER_BEDS): Thing[] {
  const boxes = things.map(({ model, matrix }) => {
    const mesh = new Mesh(model.geometry);
    if (matrix) mesh.applyMatrix4(new Matrix4().fromArray(matrix));
    return new Box3().setFromObject(mesh, true);
  });
  const sizes = boxes.map((box, i) => ({ id: String(i), size: [box.max.x - box.min.x, box.max.y - box.min.y] as [number, number] }));
  const roomy = autoArrange(sizes, PRINTER_BEDS[bed]);
  // The slicer did fit them on, so a full plate only needs smaller gaps.
  const { positions } = roomy.overflow.length ? autoArrange(sizes, PRINTER_BEDS[bed], 2) : roomy;
  return things.map((thing, i) => {
    const box = boxes[i]!;
    const [x, y] = positions[i]!;
    const matrix = new Matrix4().makeTranslation(x - (box.min.x + box.max.x) / 2, y - (box.min.y + box.max.y) / 2, -box.min.z);
    if (thing.matrix) matrix.multiply(new Matrix4().fromArray(thing.matrix));
    return { ...thing, matrix: matrix.toArray() };
  });
}
