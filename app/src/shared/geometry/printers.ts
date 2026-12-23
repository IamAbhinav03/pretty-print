/**
 * A printer's build volume, in slicer millimetres (origin at the plate's
 * front-left corner, Y toward the back).
 *
 * Read from Bambu Studio's system profiles (BambuStudio/system/BBL/machine/):
 *   P2S: "Bambu Lab P2S 0.4 nozzle.json" → fdm_bbl_3dp_001_common.json → fdm_machine_common.json
 *   H2C: "Bambu Lab H2C 0.4 nozzle.json" → fdm_bbl_3dp_002_common.json → fdm_machine_common.json
 * Keys: printable_area (width × depth), printable_height, bed_exclude_area
 * (empty for both), and wrapping_exclude_area, the patch the wrapping-detection
 * scan needs clear. The slicer only keeps it clear when wrapping detection is
 * on, so it is shown as a warning zone, not a hard limit.
 *
 * Pure data: safe to import on the server.
 */

/** A rectangle on the plate: `[x0, y0, x1, y1]`, x0 < x1, y0 < y1. */
export type PlateRect = [number, number, number, number];

/**
 * Where one nozzle can print, on a printer with several whose preset says so
 * (Bambu's H2 series: extruder_printable_area and extruder_printable_height).
 * `index` is the printer's own numbering (H2: 0 right, 1 left), already turned
 * from the preset's order by physical_extruder_map; points are plate mm from
 * the front-left corner.
 */
export type ExtruderArea = {
  index: number;
  /** "Left nozzle", filled in by the server once it knows the printer; absent straight from the slicer. */
  label?: string;
  polygon: Array<[number, number]>;
  /** How tall it can print, when the preset says. */
  height: number | null;
};

export type PrinterBed = {
  /** The printer's name as the slicer gives it. */
  name: string;
  /** printable_area along X. */
  width: number;
  /** printable_area along Y. */
  depth: number;
  /** printable_height. */
  height: number;
  /** Where the slicer's plate starts, `[x, y]`. Only the slicer cares; the 3D views draw the bed from 0. Read a missing one as [0, 0]. */
  origin?: [number, number];
  /** bed_exclude_area: nothing may be placed here. */
  excludeAreas: PlateRect[];
  /** wrapping_exclude_area: kept clear only when wrapping detection is on. May run past the plate's edge. */
  keepClearAreas: PlateRect[];
  /** Each nozzle's reach, on a printer whose nozzles cannot all print everywhere. Missing: every nozzle reaches the whole bed. */
  extruderAreas?: ExtruderArea[];
};
