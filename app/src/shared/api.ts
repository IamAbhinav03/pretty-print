import type { PrinterId } from "./geometry/printers";
import type { ModelFormat } from "./geometry/types";
import type { PrinterState } from "./printer-state";
import type { PlateObjectPlacement, PrintSettings } from "./print-settings";
import type { JobStatus, PlateStatus } from "./status";

/** Everything the server sends the screens, in one place. Dates are ISO strings. */

export type Role = "admin" | "user";
export type Me = { role: Role; id: number; name: string };

export type Size3 = { x: number; y: number; z: number };

export type JobView = {
  id: number;
  /** "PP-104" */
  ref: string;
  title: string;
  quantity: number;
  note: string;
  /** Filament id from shared/filaments.ts, or null when an old job named none. */
  filament: string | null;
  colourName: string | null;
  colourHex: string | null;
  status: JobStatus;
  modelName: string;
  modelFormat: ModelFormat;
  modelBytes: number;
  size: Size3 | null;
  /** Weight of one copy. Null while it is being weighed, or if that failed. */
  grams: number | null;
  weighing: boolean;
  /** Why it was sent back. */
  remarks: string | null;
  owner: { id: number; name: string };
  /** Null until a browser has drawn it. */
  pictureUrl: string | null;
  /** 1 for the next one up; null unless it is in the queue. */
  place: number | null;
  /** Copies already on plates that are not failed or taken apart. */
  plated: number;
  plates: Array<{ id: number; ref: string; status: PlateStatus }>;
  createdAt: string;
};

export type Upload = { path: string; name: string; bytes: number; format: ModelFormat };
export type Weighed = { grams: number | null; size: Size3 | null };

export type NewJobInput = {
  title: string;
  quantity: number;
  note: string;
  filament: string;
  colourName: string;
  upload: Upload;
  size: Size3 | null;
  grams: number | null;
};

export type PlateItemView = {
  jobId: number;
  ref: string;
  title: string;
  owner: string;
  status: JobStatus;
  copies: number;
  quantity: number;
  pictureUrl: string | null;
};

export type PlateView = {
  id: number;
  /** "PL-7" */
  ref: string;
  status: PlateStatus;
  printer: { id: number; name: string; bed: PrinterId; connected: boolean };
  filament: string;
  colourName: string;
  colourHex: string;
  processPreset: string;
  filamentPreset: string;
  bedType: string;
  settings: PrintSettings;
  notes: string;
  grams: number | null;
  /** Print time, for admins only (members never get plates). */
  seconds: number | null;
  supportUsed: boolean | null;
  hasFile: boolean;
  taskName: string | null;
  /** Why slicing failed, and the slicer's own words. */
  error: string | null;
  errorDetail: string | null;
  /** Why the printer stopped. */
  printError: string | null;
  pictureUrl: string | null;
  items: PlateItemView[];
  createdAt: string;
};

/** One plate, with where everything sits. */
export type PlateDetail = PlateView & {
  /** False on older plates, where only the slicer knows where the copies went. */
  exact: boolean;
  placements: Array<{ jobId: number; copies: number; placement: PlateObjectPlacement }>;
};

export type NewPlateInput = {
  printerId: number;
  processPreset: string;
  filamentPreset: string;
  filament: string;
  colourName: string;
  bedType: string;
  settings: PrintSettings;
  notes: string;
  items: Array<{ jobId: number; matrices: number[][]; paint: { enforce: number[]; block: number[] } }>;
};

export type PrinterView = {
  id: number;
  name: string;
  model: string;
  bed: PrinterId;
  bedType: string;
  host: string;
  serial: string;
  hasAccessCode: boolean;
  /** Has everything it needs to be reached over the LAN. */
  configured: boolean;
  live: PrinterState | null;
};

/** What a plate can be made with, per printer. */
export type PrintOptions = Array<{
  id: number;
  name: string;
  bed: PrinterId;
  bedType: string;
  defaultProcess: string;
  processes: string[];
  /** Slicer filament profiles; `mine` marks the makerspace's own. */
  filaments: Array<{ name: string; type: string; mine: boolean }>;
}>;

export type SendInput = { amsTray: number | null; bedLevelling: boolean; flowCali: boolean; timelapse: boolean };

/** What the live-updates stream (GET /api/events) announces. */
export type Topic = "jobs" | "plates" | "printers";

export type ApiError = { error: string; fields?: Record<string, string>; detail?: string };
