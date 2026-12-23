/**
 * The print history (admins only): one row per print run on any printer,
 * sent from the portal or started on the printer itself. The contract
 * between server/history (recorder + routes/history.ts) and pages/history.
 */
export type RunSource = "portal" | "printer";
export type RunStatus = "printing" | "paused" | "printed" | "failed" | "cancelled";
export const RUN_STATUSES: RunStatus[] = ["printing", "paused", "printed", "failed", "cancelled"];

export type RunFilament = {
  /** "PLA", "PETG"… null when the printer did not say. */
  type: string | null;
  /** "#rrggbb", null when unknown. */
  colourHex: string | null;
  /** Grams of this filament, when known. */
  grams: number | null;
};

export type RunView = {
  id: string;
  source: RunSource;
  /** The plate's name for portal runs; the file name the printer reports for the others. */
  name: string;
  /** Portal runs: the plate code, to link to /plates/:code. */
  plateCode: string | null;
  /** The file on the printer, when it says. */
  file: string | null;
  /** Owners of the parts on the plate (portal runs); empty for outside runs. */
  /** `id` seeds their creature, as everywhere else in the app. */
  people: Array<{ id: string; code: string; name: string }>;
  printer: { code: string; name: string };
  filaments: RunFilament[];
  /** What the slicer predicted. */
  gramsEstimated: number | null;
  /** What was used, when the printer or file says (finished runs). */
  gramsUsed: number | null;
  status: RunStatus;
  /** 0–100, live while printing or paused; the last value seen otherwise. */
  percent: number | null;
  layer: number | null;
  totalLayers: number | null;
  remainingMinutes: number | null;
  /** The printer's error, for failed runs. */
  error: string | null;
  startedAt: string;
  endedAt: string | null;
};

/** GET /api/history?q=&printer=&status=&filament=&source=&from=&to=&page= */
export type HistoryQuery = {
  q?: string;
  /** Printer code. */
  printer?: string;
  status?: RunStatus;
  /** Filament type. */
  filament?: string;
  source?: RunSource;
  /** ISO dates, inclusive by day. */
  from?: string;
  to?: string;
  /** 1-based; 50 per page, newest first. */
  page?: number;
};

export type HistoryPage = {
  runs: RunView[];
  total: number;
  page: number;
  pageSize: number;
  /** When the very first run started, whatever the filters: the From date shows it until one is picked. */
  firstStartedAt: string | null;
};

/** GET /api/history/:id: the row plus everything the printer reported, for the drawer on outside runs. */
export type RunDetail = RunView & { reported: Record<string, unknown> };

/** Live updates: the server announces the topic "history" when a run starts, moves (at most every 10 s) or ends. */
export const HISTORY_TOPIC = "history" as const;
