/** What a printer tells us over the LAN, as the server keeps it and the screens show it. */

export type AmsTray = {
  /**
   * Index for ams_mapping and tray_now: unit × 4 + slot for 4-slot units,
   * the unit id (128–135) for an AMS HT, 254/255 for the external spools.
   */
  index: number;
  /** AMS unit id, or -1 for an external spool. */
  unit: number;
  slot: number;
  /** Which extruder it feeds: 0 right/main, 1 left (H2 series). */
  extruder: number;
  type: string | null;
  /** "#RRGGBB", or null for an empty slot. */
  colour: string | null;
  /** Bambu filament id, e.g. "GFA00". */
  infoIdx: string | null;
  /** Percent left, when the AMS knows (Bambu spools). */
  remain: number | null;
  name: string | null;
};

export type PrinterState = {
  connection: "connecting" | "online" | "offline" | "error";
  error: string | null;
  lastReportAt: number | null;
  gcodeState: string | null;
  percent: number | null;
  /** Minutes left, as the printer reports it. */
  remainingMinutes: number | null;
  layer: number | null;
  totalLayers: number | null;
  subtask: string | null;
  printError: number | null;
  nozzleTemp: number | null;
  bedTemp: number | null;
  trays: AmsTray[];
  /** Tray feeding now, as an ams_mapping index, or null. */
  trayNow: number | null;
  /**
   * False when the printer requires signed commands (Developer Mode off):
   * it can be watched but not told to print. Null until a full report.
   */
  commandsAllowed: boolean | null;
};
