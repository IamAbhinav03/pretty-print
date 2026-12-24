import type { RunFilament, RunStatus } from "@shared/history";

import { parseMoonrakerMetadata } from "./details";

/*
 * Earlier prints, as the printers (or Bambu's cloud) remember them, turned
 * into history rows. Pure: import.ts does the asking and the writing.
 */

type Json = Record<string, any>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** One earlier print, ready to become a print_runs row on its printer. */
export type ImportedRun = {
  /** Unique per printer: "moonraker:000287", "bambu-cloud:123456". Imports skip keys they already have. */
  key: string;
  name: string;
  file: string | null;
  status: Exclude<RunStatus, "printing" | "paused">;
  filaments: RunFilament[];
  gramsEstimated: number | null;
  gramsUsed: number | null;
  error: string | null;
  startedAt: Date;
  endedAt: Date | null;
  reported: Record<string, unknown>;
};

/** "folder/Part_PLA_1h2m.gcode" → "Part_PLA_1h2m", as the recorder names outside prints. */
export const nameOfFile = (file: string) => file.replace(/^.*\//, "").replace(/\.(gcode|bgcode|g|gco)$/i, "") || file;

/** Klipper's words for how a job ended. Jobs still going are left to the recorder. */
function moonrakerStatus(status: string): ImportedRun["status"] | null {
  if (status === "completed") return "printed";
  if (status === "cancelled") return "cancelled";
  if (status === "in_progress") return null;
  // error, klippy_shutdown, klippy_disconnect, server_exit, interrupted
  return "failed";
}

const FAILED_WORDS: Record<string, string> = {
  klippy_shutdown: "Klipper shut down during the print.",
  klippy_disconnect: "Klipper lost its connection during the print.",
  server_exit: "Moonraker stopped during the print.",
  interrupted: "The print was interrupted (the printer lost power or restarted).",
  error: "The printer reported an error.",
};

/** One job from Moonraker's /server/history/list. Null for jobs still going, or that say too little. */
export function fromMoonrakerJob(job: unknown): ImportedRun | null {
  if (!isObject(job)) return null;
  const file = str(job.filename);
  const id = str(job.job_id);
  const start = num(job.start_time);
  const status = moonrakerStatus(String(job.status ?? ""));
  if (!file || !id || start === null || !status) return null;
  // Moonraker writes 0 (1970) or nothing for a job it lost track of: then it ran for its total_duration, if it says.
  const total = num(job.total_duration);
  const rawEnd = num(job.end_time);
  const end = rawEnd !== null && rawEnd > start ? rawEnd : total !== null && total > 0 ? start + total : null;
  const meta = isObject(job.metadata) ? job.metadata : {};
  const details = parseMoonrakerMetadata({ result: meta });
  const weight = num(meta.filament_weight_total);
  const length = num(meta.filament_total);
  const usedMm = num(job.filament_used);
  // What it really pulled, at the file's grams per mm; a cancelled print used less than the slicer said.
  const gramsUsed = usedMm !== null && usedMm > 0 && weight && length ? Math.round(((usedMm * weight) / length) * 10) / 10 : null;
  return {
    key: `moonraker:${id}`,
    name: nameOfFile(file),
    file,
    status,
    filaments: details?.filaments ?? [],
    gramsEstimated: details?.gramsEstimated ?? weight,
    gramsUsed,
    error: status === "failed" ? (FAILED_WORDS[String(job.status)] ?? FAILED_WORDS.error!) : null,
    startedAt: new Date(start * 1000),
    endedAt: end !== null ? new Date(end * 1000) : null,
    reported: {
      imported: "moonraker",
      moonrakerJobId: id,
      moonrakerFile: file,
      moonrakerStatus: job.status ?? null,
      printSeconds: num(job.print_duration),
      totalSeconds: total,
      filamentUsedMm: usedMm,
      details: details?.raw ?? {},
      slotsChecked: true,
    },
  };
}

/** "#RRGGBB" from Bambu's "RRGGBBAA", or null. */
function bambuColour(v: unknown): string | null {
  const m = typeof v === "string" ? /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(v.trim()) : null;
  return m ? `#${m[1]!.toLowerCase()}` : null;
}

/**
 * How a cloud task ended. Bambu's numbers: 2 finished, 3 failed or stopped; 1 and 4 are still going.
 * Anything else that has an end time is taken as cancelled; the raw number is kept in `reported`.
 */
function bambuStatus(task: Json): ImportedRun["status"] | null {
  const status = num(task.status);
  if (status === 2) return "printed";
  if (status === 3) return "failed";
  if (status === 1 || status === 4) return null;
  return str(task.endTime) ? "cancelled" : null;
}

/** One task from Bambu's cloud (GET /v1/user-service/my/tasks). Null for prints still going. */
export function fromBambuTask(task: unknown): ImportedRun | null {
  if (!isObject(task)) return null;
  const id = num(task.id) ?? str(task.id);
  const start = str(task.startTime);
  const status = bambuStatus(task);
  if (id === null || !start || !status || Number.isNaN(Date.parse(start))) return null;
  const end = str(task.endTime);
  const mapping = Array.isArray(task.amsDetailMapping) ? (task.amsDetailMapping as unknown[]).filter(isObject) : [];
  // The tray it really printed from (target) when the cloud says, else what the file asked for (source).
  const filaments: RunFilament[] = mapping
    .map((m) => ({
      type: str(m.targetFilamentType) ?? str(m.filamentType),
      colourHex: bambuColour(m.targetColor) ?? bambuColour(m.sourceColor),
      grams: num(m.weight),
    }))
    .filter((f) => f.type || f.colourHex);
  const weight = num(task.weight);
  const title = str(task.title) ?? str(task.designTitle) ?? `Cloud print ${id}`;
  const plate = str(task.plateName);
  return {
    key: `bambu-cloud:${id}`,
    name: plate && plate !== title ? `${title} · ${plate}` : title,
    file: str(task.title),
    status,
    filaments,
    gramsEstimated: weight,
    gramsUsed: status === "printed" ? weight : null,
    error: status === "failed" ? "The print failed or was stopped (Bambu Cloud does not say which)." : null,
    startedAt: new Date(start),
    endedAt: end && !Number.isNaN(Date.parse(end)) ? new Date(end) : null,
    reported: {
      imported: "bambu-cloud",
      cloudTaskId: id,
      cloudStatus: task.status ?? null,
      design: str(task.designTitle),
      plateIndex: num(task.plateIndex),
      mode: str(task.mode),
      lengthMm: num(task.length),
      costSeconds: num(task.costTime),
      amsDetailMapping: mapping,
      cover: str(task.cover),
    },
  };
}

/**
 * Is this earlier print one the recorder already has (it was watching when it ran)?
 * Same file or name, started within ten minutes.
 */
export function alreadyRecorded(run: ImportedRun, existing: Array<{ name: string; file: string | null; startedAt: Date }>): boolean {
  const near = 10 * 60 * 1000;
  const names = new Set([run.name, run.file, run.file ? nameOfFile(run.file) : null].filter(Boolean));
  return existing.some((e) => Math.abs(e.startedAt.getTime() - run.startedAt.getTime()) < near && (names.has(e.name) || (e.file !== null && (names.has(e.file) || names.has(nameOfFile(e.file))))));
}
