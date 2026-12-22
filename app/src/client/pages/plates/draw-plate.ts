import { request } from "@client/lib/api";
import { drawPlate, drawPrinterPicture } from "@client/three/picture";
import type { PlateDetail } from "@shared/api";
import { loadModel } from "@shared/geometry/load";
import type { LoadedModel } from "@shared/geometry/types";

/** One copy on the bed: its model, its part's colour, and where it sits (column-major 4×4, slicer space). */
export type Thing = { key: string; partId: string; model: LoadedModel; colour: string; matrix: number[] };

/** Every copy on a plate and where it goes. Each part's mesh is fetched once, however many copies it has. */
export async function thingsOn(plate: Pick<PlateDetail, "parts">): Promise<Thing[]> {
  const groups = await Promise.all(plate.parts.map(async (part) => ({ part, model: await loadModel(part.meshUrl, "stl") })));
  return groups.flatMap(({ part, model }) => part.objects.map((o) => ({ key: o.id, partId: part.partId, model, colour: part.colourHex, matrix: o.matrix })));
}

/** Draw a plate from its real models. Heavy (three.js): import it only when a picture is missing. */
export async function drawPlateOf(code: string): Promise<Blob> {
  const plate = await request<PlateDetail>(`/plates/${encodeURIComponent(code)}`);
  return drawPlate(plate.printer.bed, await thingsOn(plate));
}

/**
 * The pictures the printer shows on its screen for a plate, from its real
 * models: every copy where it sits, in the plate's colour, as the plate
 * builder draws them. Heavy (three.js), like drawPlateOf.
 */
export async function drawPrinterPictureOf(plate: Pick<PlateDetail, "parts" | "colourHex">) {
  const things = await thingsOn(plate);
  return drawPrinterPicture(things.map((t) => ({ model: t.model, colour: plate.colourHex, matrix: t.matrix })));
}
