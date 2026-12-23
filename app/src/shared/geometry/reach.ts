import type { ExtruderArea, PlateRect, PrinterBed } from "./printers";

/*
 * Which nozzles can print what is on a plate, on a printer whose nozzles do
 * not all reach the whole bed. The H2C's preset says its left nozzle reaches
 * x 0–325 mm and its right one x 25–330 mm (and 320 / 325 mm up), so a part in
 * the first 25 mm prints only with the left nozzle; Bambu Studio refuses to
 * slice it for the right one ("Some filaments cannot be mapped to correct
 * extruders"). Pure: safe on the server and in tests.
 */

/** What a footprint test needs from an object: its box in plate mm. A third value, when given, is its height. */
export type Footprint = { min: readonly number[]; max: readonly number[] };

/** A hair of slack, so an object resting exactly on a zone's edge still counts as inside. */
const SLACK = 0.01;

/** Is the point inside the polygon, or on its edge? */
export function pointInPolygon(x: number, y: number, polygon: ReadonlyArray<readonly [number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    // On this edge (within the slack): inside.
    const len = Math.hypot(xj - xi, yj - yi);
    if (len > 0) {
      const t = ((x - xi) * (xj - xi) + (y - yi) * (yj - yi)) / (len * len);
      if (t >= 0 && t <= 1 && Math.hypot(xi + t * (xj - xi) - x, yi + t * (yj - yi) - y) <= SLACK) return true;
    }
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Does the area hold the whole footprint? Its four corners inside (the presets' areas are convex), and under its height. */
export function holds(area: ExtruderArea, box: Footprint): boolean {
  const [x0, y0] = [box.min[0]!, box.min[1]!];
  const [x1, y1] = [box.max[0]!, box.max[1]!];
  const corners: Array<[number, number]> = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  if (!corners.every(([x, y]) => pointInPolygon(x, y, area.polygon))) return false;
  const top = box.max[2];
  return area.height == null || top == null || top <= area.height + SLACK;
}

/** "Left nozzle", or "Nozzle 2" when the server has not named it. */
const nameOf = (area: Pick<ExtruderArea, "index" | "label">) => area.label ?? `Nozzle ${area.index + 1}`;
/** "the left nozzle", "T2". */
const said = (area: Pick<ExtruderArea, "index" | "label">) => {
  const name = nameOf(area);
  return /^T\d+$/.test(name) ? name : `the ${name.toLowerCase()}`;
};
/** "the left nozzle", "the left nozzle or T3". */
const either = (areas: ExtruderArea[]) => areas.map(said).join(" or ");

/**
 * Why each nozzle cannot print this plate, by the printer's index; a nozzle
 * missing from the map can. Empty on a printer whose preset says nothing, or
 * with nothing on the plate.
 */
export function reachBlocks(boxes: readonly Footprint[], bed: Pick<PrinterBed, "extruderAreas">): Map<number, string> {
  const out = new Map<number, string>();
  const areas = bed.extruderAreas ?? [];
  if (areas.length < 2) return out;
  for (const area of areas) {
    for (const box of boxes) {
      if (holds(area, box)) continue;
      const flat = { min: box.min.slice(0, 2), max: box.max.slice(0, 2) };
      if (!holds(area, flat)) {
        const others = areas.filter((a) => a.index !== area.index && holds(a, flat));
        out.set(area.index, others.length ? `Part of the plate is where only ${either(others)} reaches.` : `Part of the plate is where ${said(area)} can't reach.`);
      } else {
        out.set(area.index, `Part of the plate is taller than ${said(area)} reaches (${area.height} mm).`);
      }
      break;
    }
  }
  return out;
}

/**
 * The nozzles that can print everything on the plate, by the printer's index,
 * or null when every nozzle can (no reach data, or nothing in a zone). An
 * empty list: no one nozzle can (parts in both nozzles' own zones).
 */
export function plateReach(boxes: readonly Footprint[], bed: Pick<PrinterBed, "extruderAreas">): number[] | null {
  const blocked = reachBlocks(boxes, bed);
  if (blocked.size === 0) return null;
  return (bed.extruderAreas ?? []).map((a) => a.index).filter((i) => !blocked.has(i));
}

/* ---------- drawing the zones ---------- */

/** The box round a polygon, as a rect. */
export function rectOf(polygon: ReadonlyArray<readonly [number, number]>): PlateRect {
  const xs = polygon.map((p) => p[0]);
  const ys = polygon.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** `a` with `b` cut out of it: up to four rects. */
export function subtract(a: PlateRect, b: PlateRect): PlateRect[] {
  const [ax0, ay0, ax1, ay1] = a;
  const [bx0, by0, bx1, by1] = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  if (bx0 >= bx1 || by0 >= by1) return [a];
  const out: PlateRect[] = [];
  if (ay0 < by0) out.push([ax0, ay0, ax1, by0]);
  if (by1 < ay1) out.push([ax0, by1, ax1, ay1]);
  if (ax0 < bx0) out.push([ax0, by0, bx0, by1]);
  if (bx1 < ax1) out.push([bx1, by0, ax1, by1]);
  return out;
}

export type OnlyZone = { index: number; label: string; rects: PlateRect[] };

/**
 * The parts of the bed only one nozzle reaches, to draw: each nozzle's area
 * (as the box round it, which the presets' rectangles are) on the bed, less
 * every other nozzle's. H2C: "Left nozzle only" x 0–25, "Right nozzle only"
 * x 325–330. Nozzles with no zone of their own are left out.
 */
export function onlyZones(bed: Pick<PrinterBed, "width" | "depth" | "extruderAreas">): OnlyZone[] {
  const areas = bed.extruderAreas ?? [];
  if (areas.length < 2) return [];
  const plate: PlateRect = [0, 0, bed.width, bed.depth];
  return areas
    .map((area) => {
      const own = rectOf(area.polygon);
      let rects: PlateRect[] = [[Math.max(own[0], plate[0]), Math.max(own[1], plate[1]), Math.min(own[2], plate[2]), Math.min(own[3], plate[3])]];
      for (const other of areas) if (other !== area) rects = rects.flatMap((r) => subtract(r, rectOf(other.polygon)));
      return { index: area.index, label: `${nameOf(area)} only`, rects: rects.filter((r) => r[2] - r[0] > 0.5 && r[3] - r[1] > 0.5) };
    })
    .filter((z) => z.rects.length > 0);
}
