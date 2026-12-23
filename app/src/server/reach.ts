import type { Printer } from "@server/db/schema";
import { linkKindOf } from "@server/links/config";
import { catalogue } from "@server/slicer";
import type { ExtruderArea, PrinterBed } from "@shared/geometry/printers";
import { plateReach } from "@shared/geometry/reach";
import { nozzleLabel } from "@shared/nozzles";

/*
 * Each nozzle's reach for a printer, from its machine preset (see
 * slicer/src/presets.js extruderAreasOf). A printer added before the slicer
 * said this has none in its stored bed, so the catalogue entry for its machine
 * preset is asked; the slicer being away just means no zones.
 */

type ReachPrinter = Pick<Printer, "bed" | "engine" | "machinePreset" | "link">;

/** The areas as stored or from the catalogue, each named for the printer ("Left nozzle", "T2"). Undefined when every nozzle reaches everywhere. */
export async function extruderAreasFor(printer: ReachPrinter, machine = printer.machinePreset): Promise<ExtruderArea[] | undefined> {
  let areas = machine === printer.machinePreset ? printer.bed?.extruderAreas : undefined;
  if (!areas) {
    const list = await catalogue().catch(() => []);
    areas = list.flatMap((e) => (e.engine === printer.engine ? e.nozzles : [])).find((n) => n.machine === machine)?.bed.extruderAreas;
  }
  return namedAreas(printer, areas);
}

/** The areas with the printer's own names on them. */
export function namedAreas(printer: Pick<Printer, "link">, areas: ExtruderArea[] | undefined): ExtruderArea[] | undefined {
  if (!areas || areas.length < 2) return undefined;
  const link = { link: linkKindOf(printer) };
  return areas.map((a) => ({ ...a, label: nozzleLabel(link, a.index, areas.length) }));
}

/** A bed with its nozzles' reach, for the builder. */
export async function bedWithReach(printer: ReachPrinter, bed: PrinterBed): Promise<PrinterBed> {
  const extruderAreas = await extruderAreasFor(printer);
  return extruderAreas ? { ...bed, extruderAreas } : bed;
}

/** One object as the slicer reports where it landed: its box's corner and size, in slicer mm. */
export type SlicedBox = { x: number; y: number; z: number; width: number; depth: number; height: number };

/**
 * The nozzles that reach every object of a slice, from the slicer's own boxes
 * (moved so the plate starts at 0, 0). Null when any nozzle can.
 */
export function reachOfSlice(boxes: ReadonlyArray<SlicedBox | null | undefined>, areas: ExtruderArea[] | undefined, origin: readonly [number, number] = [0, 0]): number[] | null {
  if (!areas) return null;
  const feet = boxes.flatMap((b) =>
    b
      ? [
          {
            min: [b.x - origin[0], b.y - origin[1], b.z],
            max: [b.x - origin[0] + b.width, b.y - origin[1] + b.depth, b.z + b.height],
          },
        ]
      : [],
  );
  return plateReach(feet, { extruderAreas: areas });
}
