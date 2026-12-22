import { inflateSync } from "fflate";

/*
 * The picture a printer shows on its screen for a print. Bambu Studio's
 * window draws it; the command-line slicer cannot, so it leaves the
 * relationships in _rels/.rels pointing at files that are not there.
 * The browser draws the two PNGs and this puts them into a copy of the
 * sliced .gcode.3mf just before it goes to the printer.
 *
 * Sizes and names as Bambu Studio writes them (PartPlate.hpp and
 * bbs_3mf.hpp): Metadata/plate_1.png at 512 × 512, Metadata/plate_1_small.png
 * at 128 × 128, both stored without compression.
 *
 * The zip is rewritten by hand rather than unpacked and packed again: every
 * entry that is kept, the G-code and its .md5 above all, is copied byte for
 * byte, compressed data and headers included. Only the central directory is
 * written anew.
 */

export const PRINTER_PICTURE = { large: 512, small: 128 } as const;

export const LARGE_NAME = "Metadata/plate_1.png";
export const SMALL_NAME = "Metadata/plate_1_small.png";
/** Bambu Studio also writes the picture without lighting; the plate's settings name both. */
export const NO_LIGHT_NAME = "Metadata/plate_no_light_1.png";
const MODEL_SETTINGS = "Metadata/model_settings.config";
const CONTENT_TYPES = "[Content_Types].xml";
const RELS = "_rels/.rels";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Width and height from a PNG's header, or null when it is not a PNG. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.byteLength < 24 || !PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The first chunk must be IHDR: length (4), "IHDR" (4), width (4), height (4).
  if (String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!) !== "IHDR") return null;
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** Why a printer picture will not do, or null when it is fine. */
export function printerPictureProblem(bytes: Uint8Array, side: number): string | null {
  const size = pngSize(bytes);
  if (!size) return "Printer pictures must be PNG.";
  if (size.width !== side || size.height !== side) return `That printer picture should be ${side} × ${side} pixels, not ${size.width} × ${size.height}.`;
  return null;
}

/* ---------- zip ---------- */

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const ZIP64_LOCATOR = 0x07064b50;

export class ZipError extends Error {}

let crcTable: Uint32Array | null = null;
export function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = crcTable[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

type Entry = {
  name: string;
  /** The central directory record as it is in the file. */
  record: Uint8Array;
  method: number;
  compressedSize: number;
  localOffset: number;
};

function readEntries(zip: Uint8Array): { entries: Entry[]; directoryOffset: number; comment: Uint8Array } {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  // The end record sits in the last 22 bytes, plus a comment of up to 64 KiB.
  let end = -1;
  for (let i = zip.byteLength - 22; i >= Math.max(0, zip.byteLength - 22 - 0xffff); i -= 1) {
    if (view.getUint32(i, true) === END) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new ZipError("Not a zip file.");
  if (end >= 20 && view.getUint32(end - 20, true) === ZIP64_LOCATOR) throw new ZipError("Zip64 files are not handled.");
  const count = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true);
  const directoryOffset = view.getUint32(end + 16, true);
  const commentLength = view.getUint16(end + 20, true);
  if (view.getUint16(end + 4, true) !== 0 || view.getUint16(end + 6, true) !== 0) throw new ZipError("Split zips are not handled.");
  if (directoryOffset + directorySize > end) throw new ZipError("The zip's directory is out of place.");

  const entries: Entry[] = [];
  let at = directoryOffset;
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > end || view.getUint32(at, true) !== CENTRAL) throw new ZipError("The zip's directory is damaged.");
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const noteLength = view.getUint16(at + 32, true);
    const size = 46 + nameLength + extraLength + noteLength;
    const compressedSize = view.getUint32(at + 20, true);
    const localOffset = view.getUint32(at + 42, true);
    if (compressedSize === 0xffffffff || localOffset === 0xffffffff || view.getUint32(at + 24, true) === 0xffffffff) throw new ZipError("Zip64 entries are not handled.");
    if (localOffset >= directoryOffset || view.getUint32(localOffset, true) !== LOCAL) throw new ZipError("A zip entry is out of place.");
    entries.push({
      name: new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength)),
      record: zip.subarray(at, at + size),
      method: view.getUint16(at + 10, true),
      compressedSize,
      localOffset,
    });
    at += size;
  }
  return { entries, directoryOffset, comment: zip.subarray(end + 22, end + 22 + commentLength) };
}

/** An entry's contents, unpacked. Only for the small XML parts this changes. */
function contentsOf(zip: Uint8Array, entry: Entry): Uint8Array {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const start = entry.localOffset + 30 + view.getUint16(entry.localOffset + 26, true) + view.getUint16(entry.localOffset + 28, true);
  const data = zip.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) return data;
  if (entry.method === 8) return inflateSync(data);
  throw new ZipError(`Zip method ${entry.method} is not handled.`);
}

/** The date and time fields zips use (two-second steps, local time). */
function dosTime(date: Date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

/** A stored (uncompressed) entry: its local header with data, and its central record minus the offset. */
function storedEntry(name: string, data: Uint8Array, when: Date) {
  const nameBytes = new TextEncoder().encode(name);
  const crc = crc32(data);
  const { time, day } = dosTime(when);
  const local = new Uint8Array(30 + nameBytes.length + data.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, LOCAL, true);
  lv.setUint16(4, 20, true);
  lv.setUint16(6, 0, true);
  lv.setUint16(8, 0, true);
  lv.setUint16(10, time, true);
  lv.setUint16(12, day, true);
  lv.setUint32(14, crc, true);
  lv.setUint32(18, data.length, true);
  lv.setUint32(22, data.length, true);
  lv.setUint16(26, nameBytes.length, true);
  lv.setUint16(28, 0, true);
  local.set(nameBytes, 30);
  local.set(data, 30 + nameBytes.length);

  const record = new Uint8Array(46 + nameBytes.length);
  const cv = new DataView(record.buffer);
  cv.setUint32(0, CENTRAL, true);
  cv.setUint16(4, 20, true);
  cv.setUint16(6, 20, true);
  cv.setUint16(8, 0, true);
  cv.setUint16(10, 0, true);
  cv.setUint16(12, time, true);
  cv.setUint16(14, day, true);
  cv.setUint32(16, crc, true);
  cv.setUint32(20, data.length, true);
  cv.setUint32(24, data.length, true);
  cv.setUint16(28, nameBytes.length, true);
  record.set(nameBytes, 46);
  return { local, record };
}

const plain = (bytes: Uint8Array) => new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Where a central record says its entry starts. */
const setOffset = (record: Uint8Array, offset: number) => new DataView(record.buffer, record.byteOffset, record.byteLength).setUint32(42, offset, true);

/**
 * A copy of the zip where each name in `put` gets those contents: an entry
 * already there is replaced where it stands, a new one goes at the end.
 * Everything else is copied exactly.
 */
export function rewriteZip(input: Uint8Array, put: Map<string, Uint8Array>, when = new Date()): Uint8Array {
  // A plain view: a Node Buffer's slice() shares memory, and the input must not change.
  const zip = plain(input);
  const { entries, directoryOffset, comment } = readEntries(zip);
  const byOffset = [...entries].sort((a, b) => a.localOffset - b.localOffset);
  const endOf = new Map(byOffset.map((e, i) => [e, byOffset[i + 1]?.localOffset ?? directoryOffset]));

  const pieces: Uint8Array[] = [];
  const records: Uint8Array[] = [];
  let offset = 0;
  const lead = byOffset[0]?.localOffset ?? directoryOffset;
  if (lead > 0) {
    pieces.push(zip.subarray(0, lead));
    offset = lead;
  }
  const done = new Set<string>();
  // Entries keep their order on disk; the directory keeps its own order.
  const recordOf = new Map<Entry, Uint8Array>();
  for (const entry of byOffset) {
    if (done.has(entry.name) && put.has(entry.name)) continue; // a duplicate of one being replaced
    const replacement = put.get(entry.name);
    if (replacement) {
      const made = storedEntry(entry.name, replacement, when);
      setOffset(made.record, offset);
      pieces.push(made.local);
      recordOf.set(entry, made.record);
      offset += made.local.length;
      done.add(entry.name);
      continue;
    }
    const bytes = zip.subarray(entry.localOffset, endOf.get(entry));
    const record = entry.record.slice();
    setOffset(record, offset);
    pieces.push(bytes);
    recordOf.set(entry, record);
    offset += bytes.length;
  }
  for (const entry of entries) {
    const record = recordOf.get(entry);
    if (record) records.push(record);
  }
  for (const [name, data] of put) {
    if (done.has(name)) continue;
    const made = storedEntry(name, data, when);
    setOffset(made.record, offset);
    pieces.push(made.local);
    records.push(made.record);
    offset += made.local.length;
  }
  if (records.length > 0xffff || offset > 0xfffffff0) throw new ZipError("That zip is too big to rewrite.");

  const directoryStart = offset;
  const directorySize = records.reduce((n, r) => n + r.length, 0);
  const end = new Uint8Array(22 + comment.length);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, END, true);
  ev.setUint16(8, records.length, true);
  ev.setUint16(10, records.length, true);
  ev.setUint32(12, directorySize, true);
  ev.setUint32(16, directoryStart, true);
  ev.setUint16(20, comment.length, true);
  end.set(comment, 22);

  const out = new Uint8Array(directoryStart + directorySize + end.length);
  let at = 0;
  for (const piece of [...pieces, ...records, end]) {
    out.set(piece, at);
    at += piece.length;
  }
  return out;
}

/* ---------- the 3MF parts ---------- */

/** [Content_Types].xml with a Default for .png, or null when it already has one. */
export function withPngType(xml: string): string | null {
  if (/<Default\b[^>]*\bExtension\s*=\s*["']png["']/i.test(xml)) return null;
  const line = ' <Default Extension="png" ContentType="image/png"/>\n';
  if (!/<\/Types>/.test(xml)) return null;
  return xml.replace(/<\/Types>/, `${line}</Types>`);
}

const RELATIONSHIPS: Array<{ target: string; id: string; type: string }> = [
  { target: `/${LARGE_NAME}`, id: "rel-2", type: "http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail" },
  { target: `/${LARGE_NAME}`, id: "rel-4", type: "http://schemas.bambulab.com/package/2021/cover-thumbnail-middle" },
  { target: `/${SMALL_NAME}`, id: "rel-5", type: "http://schemas.bambulab.com/package/2021/cover-thumbnail-small" },
];

/** _rels/.rels pointing at the pictures as Bambu Studio's does, or null when it already does. */
export function withPictureRelationships(xml: string): string | null {
  if (!/<\/Relationships>/.test(xml)) return null;
  const missing = RELATIONSHIPS.filter((r) => !new RegExp(`Type\\s*=\\s*["']${r.type.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}["']`).test(xml));
  if (missing.length === 0) return null;
  const taken = new Set([...xml.matchAll(/\bId\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]));
  let n = 100;
  const lines = missing.map((r) => {
    let id = r.id;
    while (taken.has(id)) id = `rel-${(n += 1)}`;
    taken.add(id);
    return ` <Relationship Target="${r.target}" Id="${id}" Type="${r.type}"/>\n`;
  });
  return xml.replace(/<\/Relationships>/, `${lines.join("")}</Relationships>`);
}

/**
 * Metadata/model_settings.config with the plate's picture named in it, as
 * Bambu Studio writes it (thumbnail_file and thumbnail_no_light_file, right
 * after gcode_file), or null when it already names them or has no plate.
 */
export function withThumbnailKeys(xml: string): string | null {
  const plate = /<plate>([\s\S]*?)<\/plate>/.exec(xml);
  if (!plate) return null;
  const body = plate[1]!;
  const keys: Array<[string, string]> = [
    ["thumbnail_file", LARGE_NAME],
    ["thumbnail_no_light_file", NO_LIGHT_NAME],
  ];
  const missing = keys.filter(([key]) => !new RegExp(`key\\s*=\\s*["']${key}["']`).test(body));
  if (missing.length === 0) return null;
  const indent = /\n([ \t]*)<metadata\b/.exec(body)?.[1] ?? "    ";
  const lines = missing.map(([key, value]) => `${indent}<metadata key="${key}" value="${value}"/>`).join("\n");
  const gcode = /([ \t]*<metadata\b[^>]*key\s*=\s*["']gcode_file["'][^>]*\/>)/.exec(body);
  const next = gcode ? body.replace(gcode[1]!, `${gcode[1]}\n${lines}`) : body.replace(/\s*$/, `\n${lines}\n  `);
  return xml.slice(0, plate.index) + `<plate>${next}</plate>` + xml.slice(plate.index + plate[0].length);
}

/** The sliced plate with the printer's pictures in it. Pictures already there are replaced. */
export function addPrinterPictures(input: Uint8Array, pictures: { large: Uint8Array; small: Uint8Array }, when = new Date()): Uint8Array {
  const zip = plain(input);
  const { entries } = readEntries(zip);
  const put = new Map<string, Uint8Array>();
  const find = (name: string) => entries.find((e) => e.name === name);
  const types = find(CONTENT_TYPES);
  if (types) {
    const changed = withPngType(new TextDecoder().decode(contentsOf(zip, types)));
    if (changed) put.set(CONTENT_TYPES, new TextEncoder().encode(changed));
  }
  const rels = find(RELS);
  if (rels) {
    const changed = withPictureRelationships(new TextDecoder().decode(contentsOf(zip, rels)));
    if (changed) put.set(RELS, new TextEncoder().encode(changed));
  }
  const settings = find(MODEL_SETTINGS);
  if (settings) {
    const changed = withThumbnailKeys(new TextDecoder().decode(contentsOf(zip, settings)));
    if (changed) put.set(MODEL_SETTINGS, new TextEncoder().encode(changed));
  }
  put.set(LARGE_NAME, pictures.large);
  put.set(SMALL_NAME, pictures.small);
  put.set(NO_LIGHT_NAME, pictures.large);
  return rewriteZip(zip, put, when);
}
