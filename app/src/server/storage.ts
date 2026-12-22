import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";

import type { ModelFormat } from "@shared/geometry/types";

/**
 * Two volumes, both shared with the slicer and never in the web root:
 *
 *   MODELS_DIR  every uploaded model, on its own volume
 *   DATA_DIR    pictures, sliced plates and the slicer's work
 *
 * The database stores paths relative to these: "models/<uuid>.stl" means
 * MODELS_DIR/<uuid>.stl; anything else is under DATA_DIR. The slicer reads
 * the same paths the same way.
 */
export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? path.join(process.cwd(), "..", "data"));
export const MODELS_DIR = path.resolve(process.env.MODELS_DIR ?? path.join(process.cwd(), "..", "models"));
export const MODELS_PREFIX = "models/";

/**
 * The app's own scratch folder for files on their way to a printer. Not
 * DATA_DIR/work: the slicer runs as root and owns that one, and the app runs
 * as an ordinary user, so it could not write there.
 */
export function appWorkDir(): string {
  const dir = path.join(DATA_DIR, "app-work");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
const PICTURE_DIR = "pictures";
const MAX_PICTURE_BYTES = 2 * 1024 * 1024;

export const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_MB ?? 200) * 1024 * 1024;

export type { ModelFormat } from "@shared/geometry/types";

function inside(root: string, relative: string): string {
  const full = path.resolve(root, relative);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error("Path escapes the data directory");
  return full;
}

/** Resolve a stored relative path, refusing anything outside its volume. */
export function dataPath(relative: string): string {
  if (relative.startsWith(MODELS_PREFIX)) return inside(MODELS_DIR, relative.slice(MODELS_PREFIX.length));
  return inside(DATA_DIR, relative);
}

/** Stored paths of uploaded models: "models/<uuid>.stl". */
export const MODEL_PATH_RE = /^models\/([0-9a-f-]{36})\.(stl|3mf)$/;

export function formatFromName(name: string): ModelFormat | null {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".stl") return "stl";
  if (ext === ".3mf") return "3mf";
  return null;
}

/**
 * Check the bytes, not the name. A 3MF is a zip (PK\x03\x04). An STL is
 * either ASCII ("solid" … "facet") or binary, where the triangle count in the
 * header must match the file size exactly.
 */
export function sniffFormat(file: string, claimed: ModelFormat): boolean {
  const fd = fs.openSync(file, "r");
  try {
    const head = Buffer.alloc(512);
    const read = fs.readSync(fd, head, 0, 512, 0);
    const size = fs.fstatSync(fd).size;
    if (claimed === "3mf") return read >= 4 && head.readUInt32LE(0) === 0x04034b50;
    if (size >= 84) {
      const triangles = head.readUInt32LE(80);
      if (84 + triangles * 50 === size) return true;
    }
    const text = head.subarray(0, read).toString("latin1").trimStart().toLowerCase();
    return text.startsWith("solid") && /facet|endsolid/.test(text + " facet");
  } finally {
    fs.closeSync(fd);
  }
}

export class UploadError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/**
 * Stream a request body to the uploads folder without buffering it, stopping
 * at the size cap. Returns the stored path (relative) and its size.
 */
export async function saveUpload(
  body: WebReadableStream<Uint8Array>,
  originalName: string,
): Promise<{ id: string; relPath: string; bytes: number; format: ModelFormat }> {
  const format = formatFromName(originalName);
  if (!format) throw new UploadError("Only .stl and .3mf files can be printed here.", 415);

  fs.mkdirSync(MODELS_DIR, { recursive: true });
  const id = crypto.randomUUID();
  const relPath = `${MODELS_PREFIX}${id}.${format}`;
  const full = dataPath(relPath);

  let bytes = 0;
  const limiter = new Transform({
    transform(chunk, _enc, done) {
      bytes += chunk.length;
      if (bytes > MAX_UPLOAD_BYTES) {
        done(new UploadError(`That file is over the ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB limit.`, 413));
        return;
      }
      done(null, chunk);
    },
  });

  try {
    await pipeline(Readable.fromWeb(body), limiter, fs.createWriteStream(full, { flags: "wx" }));
  } catch (error) {
    fs.rmSync(full, { force: true });
    throw error instanceof UploadError ? error : new UploadError("The upload did not finish. Try again.", 400);
  }

  if (bytes === 0) {
    fs.rmSync(full, { force: true });
    throw new UploadError("That file is empty.");
  }
  if (!sniffFormat(full, format)) {
    fs.rmSync(full, { force: true });
    throw new UploadError(`That file does not look like a real .${format}.`, 415);
  }
  return { id, relPath, bytes, format };
}

/** Copy a file onto the models volume (the demo seed's models). */
export function storeModel(from: string, format: ModelFormat): { id: string; relPath: string; bytes: number } {
  fs.mkdirSync(MODELS_DIR, { recursive: true });
  const id = crypto.randomUUID();
  const relPath = `${MODELS_PREFIX}${id}.${format}`;
  fs.copyFileSync(from, dataPath(relPath));
  return { id, relPath, bytes: fs.statSync(dataPath(relPath)).size };
}

/** Write bytes onto the models volume. */
export function writeModel(bytes: Uint8Array, format: ModelFormat): { id: string; relPath: string; bytes: number } {
  fs.mkdirSync(MODELS_DIR, { recursive: true });
  const id = crypto.randomUUID();
  const relPath = `${MODELS_PREFIX}${id}.${format}`;
  fs.writeFileSync(dataPath(relPath), bytes);
  return { id, relPath, bytes: bytes.byteLength };
}

export function removeStored(relPath: string) {
  try {
    fs.rmSync(dataPath(relPath), { force: true });
  } catch {
    // Already gone, or never written.
  }
}

/** Keep a PNG a browser drew. Returns its stored path. */
export function savePicture(name: string, bytes: Uint8Array): string {
  if (bytes.byteLength > MAX_PICTURE_BYTES) throw new UploadError("That picture is too big.", 413);
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!png.every((b, i) => bytes[i] === b)) throw new UploadError("Pictures must be PNG.", 415);
  fs.mkdirSync(dataPath(PICTURE_DIR), { recursive: true });
  const relPath = path.posix.join(PICTURE_DIR, `${name}-${crypto.randomUUID().slice(0, 8)}.png`);
  fs.writeFileSync(dataPath(relPath), bytes, { flag: "wx" });
  return relPath;
}
