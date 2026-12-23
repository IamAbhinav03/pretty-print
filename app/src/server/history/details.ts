import { Writable } from "node:stream";

import { Client } from "basic-ftp";
import { unzipSync } from "fflate";

import type { RunFilament } from "@shared/history";

/*
 * What a print outside the portal can tell us about itself, read from the
 * printer's own files and APIs. Everything here is best-effort: a printer
 * that does not answer, or a file that is not there, gives null, never a guess.
 */

/** What was learned about one print: any of it may be missing. */
export type RunDetails = {
  /** The file's real name, with folder and extension, when the printer says. */
  file?: string;
  filaments?: RunFilament[];
  gramsEstimated?: number | null;
  /** The raw bits, kept in print_runs.reported. */
  raw: Record<string, unknown>;
};

type Json = Record<string, any>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** "PLA;PETG", ["PLA","PETG"] or "PLA" → a list. */
function listOf(v: unknown): string[] {
  if (typeof v === "number") return [String(v)];
  if (Array.isArray(v)) return v.map((x) => String(x ?? "").trim());
  if (typeof v === "string") return v.split(/[;,]/).map((x) => x.trim());
  return [];
}

/** "#RRGGBB" in lower case, or null. */
function hexOf(v: unknown): string | null {
  const m = typeof v === "string" ? /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(v.trim()) : null;
  return m ? `#${m[1]!.toLowerCase()}` : null;
}

/** Moonraker's /server/files/metadata answer (the whole JSON, with its "result"). */
export function parseMoonrakerMetadata(answer: unknown): RunDetails | null {
  const m = isObject(answer) ? (answer.result as unknown) : null;
  if (!isObject(m)) return null;
  const types = listOf(m.filament_type);
  const colours = [...listOf(m.filament_colors), ...listOf(m.filament_colours), ...listOf(m.filament_colour)];
  const weights = Array.isArray(m.filament_weights) ? m.filament_weights.map(num) : [];
  const total = num(m.filament_weight_total);
  const count = Math.max(types.length, colours.length);
  const filaments: RunFilament[] = [];
  for (let i = 0; i < count; i++) {
    // A slicer that writes one colour per extruder has "" for the ones it does not use; keep the type only when it says one.
    const type = types[i] || null;
    const colourHex = hexOf(colours[i]);
    if (!type && !colourHex) continue;
    filaments.push({ type, colourHex, grams: weights[i] ?? (count === 1 ? total : null) });
  }
  return {
    filaments: filaments.length ? filaments : undefined,
    gramsEstimated: total,
    raw: {
      filament_type: m.filament_type ?? null,
      filament_name: m.filament_name ?? null,
      filament_colors: m.filament_colors ?? m.filament_colours ?? m.filament_colour ?? null,
      filament_weight_total: total,
      filament_total: num(m.filament_total),
      estimated_time: num(m.estimated_time),
    },
  };
}

/** Grams from Moonraker's history: the filament length it counted, at the file's grams per mm. */
export function gramsFromHistory(answer: unknown, file: string, metadata: { weightTotal: number | null; lengthTotal: number | null }): { grams: number | null; usedMm: number | null } {
  const jobs = isObject(answer) && isObject(answer.result) && Array.isArray(answer.result.jobs) ? (answer.result.jobs as Json[]) : [];
  // Newest first, as Moonraker lists them by default; take the latest run of this file.
  const mine = jobs.find((j) => isObject(j) && j.filename === file);
  const usedMm = num(mine?.filament_used);
  if (usedMm === null || usedMm <= 0) return { grams: null, usedMm };
  const { weightTotal, lengthTotal } = metadata;
  if (!weightTotal || !lengthTotal) return { grams: null, usedMm };
  return { grams: Math.round(((usedMm * weightTotal) / lengthTotal) * 10) / 10, usedMm };
}

/** PrusaLink's /api/v1/job: what the file says about its filament and weight. */
export function parsePrusaJob(answer: unknown): RunDetails | null {
  if (!isObject(answer) || !isObject(answer.file)) return null;
  const file = answer.file as Json;
  const meta = isObject(file.meta) ? (file.meta as Json) : {};
  const pick = (...keys: string[]) => keys.map((k) => meta[k]).find((v) => v !== undefined && v !== null);
  const types = listOf(pick("filament_type", "filament type"));
  const grams = listOf(pick("filament used [g]", "filament_used_g")).map(num);
  const filaments: RunFilament[] = types.filter(Boolean).map((type, i) => ({ type, colourHex: null, grams: grams[i] ?? null }));
  const total = grams.reduce<number>((a, g) => a + (g ?? 0), 0);
  return {
    file: str(file.display_name) ?? str(file.name) ?? undefined,
    filaments: filaments.length ? filaments : undefined,
    gramsEstimated: grams.some((g) => g !== null) ? Math.round(total * 10) / 10 : null,
    raw: { file: file.path ?? file.name ?? null, meta },
  };
}

/** Bambu's Metadata/slice_info.config inside a .3mf: one <filament …/> per filament used. */
export function parseSliceInfo(xml: string): RunDetails | null {
  const filaments: RunFilament[] = [];
  const raw: Json[] = [];
  for (const tag of xml.matchAll(/<filament\b([^>]*)\/?>/g)) {
    const attrs: Record<string, string> = {};
    for (const a of tag[1]!.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]!] = a[2]!;
    const grams = num(attrs.used_g);
    raw.push(attrs);
    filaments.push({ type: str(attrs.type), colourHex: hexOf(attrs.color), grams });
  }
  if (!filaments.length) return null;
  const known = filaments.filter((f) => f.grams !== null);
  return { filaments, gramsEstimated: known.length ? Math.round(known.reduce((a, f) => a + f.grams!, 0) * 10) / 10 : null, raw: { filaments: raw } };
}

const MAX_3MF_BYTES = 60 * 1024 * 1024;

/**
 * Reads slice_info.config from the print's .3mf on the Bambu printer's storage, over the same FTPS
 * the portal sends files with. Prints from Bambu Cloud or the SD card are often not there: then null.
 */
export async function bambuSliceInfo(host: string, accessCode: string, subtask: string): Promise<RunDetails | null> {
  const client = new Client(15_000);
  try {
    await client.access({ host, port: 990, user: "bblp", password: accessCode, secure: "implicit", secureOptions: { rejectUnauthorized: false, host } });
    for (const remote of [`/${subtask}.gcode.3mf`, `/${subtask}.3mf`, `/cache/${subtask}.gcode.3mf`, `/cache/${subtask}.3mf`]) {
      let size: number;
      try {
        size = await client.size(remote);
      } catch {
        continue;
      }
      if (size <= 0 || size > MAX_3MF_BYTES) continue;
      const chunks: Buffer[] = [];
      await client.downloadTo(new Writable({ write: (chunk, _e, done) => (chunks.push(chunk), done()) }), remote);
      const files = unzipSync(new Uint8Array(Buffer.concat(chunks)), { filter: (f) => f.name === "Metadata/slice_info.config" });
      const info = files["Metadata/slice_info.config"];
      if (!info) continue;
      const details = parseSliceInfo(Buffer.from(info).toString("utf8"));
      if (details) return { ...details, file: remote.slice(1), raw: { ...details.raw, remote } };
    }
    return null;
  } catch {
    return null;
  } finally {
    client.close();
  }
}
