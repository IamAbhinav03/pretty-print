import { Writable } from "node:stream";

import { Client } from "basic-ftp";
import { unzipSync, unzlibSync } from "fflate";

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
  /** The plate's picture, when the file carries one (a Bambu .3mf). */
  picture?: Uint8Array;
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
  const m = typeof v === "string" ? /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(v.trim().replace(/^"|"$/g, "")) : null;
  return m ? `#${m[1]!.toLowerCase()}` : null;
}

/** Moonraker's /server/files/metadata answer (the whole JSON, with its "result"). */
export function parseMoonrakerMetadata(answer: unknown): RunDetails | null {
  const m = isObject(answer) ? (answer.result as unknown) : null;
  if (!isObject(m)) return null;
  const types = listOf(m.filament_type);
  const colours = [...listOf(m.filament_colors), ...listOf(m.filament_colours), ...listOf(m.filament_colour)];
  // Moonraker calls the per-slot grams filament_weight (filament_weights on some versions), and also gives filament_used_mm.
  const weights = listOf(m.filament_weight ?? m.filament_weights).map(num);
  const usedMm = listOf(m.filament_used_mm).map(num);
  const total = num(m.filament_weight_total);
  const count = Math.max(types.length, colours.length);
  const perSlot = weights.length > 0 || usedMm.length > 0;
  const names = String(m.filament_name ?? "").split(/";"/).map((n) => n.replace(/^"|"$/g, "").trim());
  const filaments: RunFilament[] = [];
  const used: number[] = [];
  for (let i = 0; i < count; i++) {
    // A slicer that writes one colour per extruder has "" for the ones it does not use; keep the type only when it says one.
    const type = types[i] || null;
    const colourHex = hexOf(colours[i]);
    if (!type && !colourHex) continue;
    // Multi-tool slicers (Orca for the U1) list every loaded slot; a slot the print never touches has 0 g / 0 mm.
    if (perSlot && !(weights[i]! > 0) && !(usedMm[i]! > 0)) continue;
    filaments.push({ type, colourHex, grams: weights[i] ?? (count === 1 ? total : null) });
    used.push(i);
  }
  // The file names every filament set up in the slicer, loaded or not; keep only the ones this print used.
  const pick = <T,>(list: T[]) => (list.length ? used.map((i) => list[i] ?? null) : null);
  return {
    filaments: filaments.length ? filaments : undefined,
    gramsEstimated: total,
    raw: {
      slots_used: used.map((i) => i + 1),
      filament_type: pick(types),
      filament_name: pick(names),
      filament_colors: pick(colours),
      filament_weight: pick(weights),
      filament_weight_total: total,
      filament_total: num(m.filament_total),
      estimated_time: num(m.estimated_time),
    },
  };
}

/**
 * What is really loaded for the slots a print uses, from a Snapmaker U1's print_task_config:
 * the slicer's filament names are only its profile ("PETG" on a slot holding PLA), so the type
 * and colour come from the toolhead each slot maps to; the grams stay the file's. Slots are 1-based,
 * as slots_used keeps them. Filaments for a toolhead it does not know about are left as the file said.
 */
export function withLoadedFilament(details: RunDetails, answer: unknown): RunDetails {
  const cfg = isObject(answer) && isObject(answer.result) && isObject(answer.result.status) ? (answer.result.status as Json).print_task_config : null;
  const slots = details.raw.slots_used;
  if (!isObject(cfg) || !Array.isArray(slots) || !details.filaments || slots.length !== details.filaments.length) return details;
  const at = (key: string, i: number) => (Array.isArray(cfg[key]) ? cfg[key][i] : undefined);
  const loaded: Json[] = [];
  const filaments = details.filaments.map((f, n) => {
    const slot = Number(slots[n]) - 1;
    const head = num(at("extruder_map_table", slot)) ?? slot;
    if (at("filament_exist", head) !== true) return f;
    const type = str(at("filament_type", head));
    const colourHex = hexOf(at("filament_color_rgba", head));
    loaded.push({ slot: slot + 1, toolhead: head + 1, type, colour: colourHex, vendor: str(at("filament_vendor", head)) });
    return { ...f, type: type && type !== "NONE" ? type : f.type, colourHex: colourHex ?? f.colourHex };
  });
  return { ...details, filaments, raw: { ...details.raw, loaded } };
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

/** PrusaLink's job: where to download its file, from the job's refs or its folder and short name. */
export function prusaDownloadPath(answer: unknown): string | null {
  const file = isObject(answer) && isObject(answer.file) ? (answer.file as Json) : null;
  if (!file) return null;
  const ref = isObject(file.refs) ? str(file.refs.download) : null;
  if (ref) return ref;
  const folder = str(file.path);
  const name = str(file.name);
  return folder && name ? `${folder.replace(/\/$/, "")}/${name}` : null;
}

/** "key = value" lines ("; key = value" in plain G-code) → a map. */
function keyValues(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^;?\s*([^=;]+?)\s*=\s*(.*)$/.exec(line);
    if (m) out[m[1]!] = m[2]!.trim();
  }
  return out;
}

/** The filament a Prusa file's metadata names: types, colours and grams per extruder; unused extruders are left out. */
function prusaFilaments(kv: Record<string, string>): RunDetails | null {
  const types = listOf(kv.filament_type ?? "");
  const grams = listOf(kv["filament used [g]"] ?? "").map(num);
  // PrusaSlicer's extruder_colour is #000000 or "" when nobody set one: that is no colour, not black.
  const colours = listOf(kv.filament_colour ?? kv.extruder_colour ?? "").map((c) => (hexOf(c) === "#000000" ? null : hexOf(c)));
  const filaments: RunFilament[] = [];
  for (let i = 0; i < types.length; i++) {
    if (!types[i]) continue;
    if (grams.length > 1 && !(grams[i]! > 0)) continue;
    filaments.push({ type: types[i]!, colourHex: colours[i] ?? null, grams: grams[i] ?? null });
  }
  const total = num(kv["total filament used [g]"]) ?? (grams.some((g) => g !== null) ? grams.reduce<number>((a, g) => a + (g ?? 0), 0) : null);
  if (!filaments.length && total === null) return null;
  return {
    filaments: filaments.length ? filaments : undefined,
    gramsEstimated: total === null ? null : Math.round(total * 100) / 100,
    raw: { filament_type: kv.filament_type ?? null, filament_colour: kv.filament_colour ?? kv.extruder_colour ?? null, filament_used_g: kv["filament used [g]"] ?? null },
  };
}

/**
 * The head of a Prusa binary G-code (.bgcode): its printer-metadata block, a few hundred bytes in,
 * says the filament type, colour and grams. Reads blocks until that one; null when it is not there.
 */
export function parseBgcodeHead(bytes: Uint8Array): RunDetails | null {
  if (bytes.length < 10 || String.fromCharCode(...bytes.subarray(0, 4)) !== "GCDE") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const checksum = view.getUint16(8, true) === 1 ? 4 : 0;
  let at = 10;
  while (at + 8 <= bytes.length) {
    const type = view.getUint16(at, true);
    const compression = view.getUint16(at + 2, true);
    const size = view.getUint32(at + 4, true);
    const stored = compression ? (at + 12 <= bytes.length ? view.getUint32(at + 8, true) : -1) : size;
    if (stored < 0) return null;
    const header = compression ? 12 : 8;
    const params = type === 5 ? 6 : 2;
    const start = at + header + params;
    if (type === 3) {
      if (start + stored > bytes.length) return null;
      let body = bytes.subarray(start, start + stored);
      if (compression === 1) body = unzlibSync(body);
      else if (compression !== 0) return null;
      return prusaFilaments(keyValues(Buffer.from(body).toString("utf8")));
    }
    // G-code blocks come after the metadata: it was never there.
    if (type === 1) return null;
    at = start + stored + checksum;
  }
  return null;
}

/** The tail of a plain Prusa G-code: PrusaSlicer writes its filament lines at the end. */
export function parseGcodeTail(text: string): RunDetails | null {
  return prusaFilaments(keyValues(text.split(/\r?\n/).filter((l) => l.startsWith(";")).join("\n")));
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
      const files = unzipSync(new Uint8Array(Buffer.concat(chunks)), { filter: (f) => f.name === "Metadata/slice_info.config" || /^Metadata\/plate_\d+\.png$/.test(f.name) });
      const info = files["Metadata/slice_info.config"];
      if (!info) continue;
      const details = parseSliceInfo(Buffer.from(info).toString("utf8"));
      const picture = Object.entries(files).find(([name]) => name.endsWith(".png"))?.[1];
      if (details) return { ...details, file: remote.slice(1), raw: { ...details.raw, remote }, picture };
    }
    return null;
  } catch {
    return null;
  } finally {
    client.close();
  }
}
