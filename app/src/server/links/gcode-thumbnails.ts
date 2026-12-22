import fs from "node:fs";
import { pipeline } from "node:stream/promises";

import { PNG } from "pngjs";

/*
 * The command-line slicer writes no thumbnail blocks into the G-code, though
 * the printer profile asks for them, so a Klipper or Prusa printer shows no
 * picture. This puts the app's own plate drawing in, in the form PrusaSlicer
 * and OrcaSlicer write: comment blocks of base64 right after the header,
 * which Moonraker, PrusaLink and the printers' screens read.
 */

export type ThumbFormat = "PNG" | "QOI" | "JPG";
export type ThumbSpec = { width: number; height: number; format: ThumbFormat };

const HEAD_BYTES = 512 * 1024;
const TAIL_BYTES = 256 * 1024;
const LINE = 78;

function parseFormat(text: string | undefined): ThumbFormat {
  const f = (text ?? "").trim().toUpperCase();
  return f === "QOI" || f === "JPG" ? f : f === "JPEG" ? "JPG" : "PNG";
}

/** What the profile asked for, from the G-code's config footer. Empty when it asked for nothing. */
export function thumbnailSpecs(gcodeText: string): ThumbSpec[] {
  const lines = [...gcodeText.matchAll(/^;\s*thumbnails\s*=\s*(.*)$/gm)];
  if (lines.length === 0) return [];
  const older = gcodeText.match(/^;\s*thumbnails_format\s*=\s*(\S+)/m)?.[1];
  const specs: ThumbSpec[] = [];
  // The last one wins: the config footer comes after anything earlier in the text.
  for (const part of lines[lines.length - 1]![1]!.split(",")) {
    const m = part.trim().match(/^(\d+)\s*x\s*(\d+)(?:\s*\/\s*([A-Za-z]+))?$/);
    if (!m) continue;
    const width = Number(m[1]);
    const height = Number(m[2]);
    if (width < 1 || height < 1 || width > 2000 || height > 2000) continue;
    specs.push({ width, height, format: m[3] ? parseFormat(m[3]) : parseFormat(older) });
  }
  return specs;
}

function readRange(file: string, start: number, length: number): Buffer {
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.alloc(length);
    const n = fs.readSync(fd, buf, 0, length, start);
    return buf.subarray(0, n);
  } finally {
    fs.closeSync(fd);
  }
}

/** The thumbnails the G-code file asks for, read from its tail only. */
export function readThumbnailSpecs(gcodePath: string): ThumbSpec[] {
  const size = fs.statSync(gcodePath).size;
  const start = Math.max(0, size - TAIL_BYTES);
  return thumbnailSpecs(readRange(gcodePath, start, size - start).toString("latin1"));
}

const HAS_BLOCK = /^;\s*thumbnail(?:_[A-Z]+)? begin /m;

/** Where the blocks go in the head: after the header block, else after the opening comment lines. */
export function insertionPoint(head: string): number {
  const end = head.match(/^; HEADER_BLOCK_END[^\n]*(?:\n|$)/m);
  if (end) return end.index! + end[0].length;
  let pos = 0;
  while (pos < head.length && head[pos] === ";") {
    const nl = head.indexOf("\n", pos);
    if (nl < 0) return head.length;
    pos = nl + 1;
  }
  return pos;
}

export type Rgba = { width: number; height: number; data: Uint8Array };

/** Scale to fit width x height, keeping the shape, centred on a transparent canvas. */
export function fitPicture(src: Rgba, width: number, height: number): Rgba {
  const scale = Math.min(width / src.width, height / src.height);
  const tw = Math.max(1, Math.min(width, Math.round(src.width * scale)));
  const th = Math.max(1, Math.min(height, Math.round(src.height * scale)));
  const out = new Uint8Array(width * height * 4);
  const ox = Math.floor((width - tw) / 2);
  const oy = Math.floor((height - th) / 2);
  const sx = src.width / tw;
  const sy = src.height / th;
  const down = sx >= 1 && sy >= 1;
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      let r = 0, g = 0, b = 0, a = 0, wsum = 0;
      const add = (xx: number, yy: number, w: number) => {
        const i = (yy * src.width + xx) * 4;
        const al = src.data[i + 3]! / 255;
        r += src.data[i]! * al * w;
        g += src.data[i + 1]! * al * w;
        b += src.data[i + 2]! * al * w;
        a += al * w;
        wsum += w;
      };
      if (down) {
        // Smaller: every source pixel the new one covers, weighted by overlap.
        const x0 = x * sx, x1 = (x + 1) * sx, y0 = y * sy, y1 = (y + 1) * sy;
        for (let yy = Math.floor(y0); yy < Math.min(src.height, Math.ceil(y1)); yy++) {
          const wy = Math.min(y1, yy + 1) - Math.max(y0, yy);
          for (let xx = Math.floor(x0); xx < Math.min(src.width, Math.ceil(x1)); xx++) add(xx, yy, wy * (Math.min(x1, xx + 1) - Math.max(x0, xx)));
        }
      } else {
        // Larger: bilinear.
        const fx = Math.min(src.width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
        const fy = Math.min(src.height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const x1 = Math.min(src.width - 1, x0 + 1), y1 = Math.min(src.height - 1, y0 + 1);
        const tx = fx - x0, ty = fy - y0;
        add(x0, y0, (1 - tx) * (1 - ty));
        add(x1, y0, tx * (1 - ty));
        add(x0, y1, (1 - tx) * ty);
        add(x1, y1, tx * ty);
      }
      if (a > 0 && wsum > 0) {
        // Colours were weighted by alpha; divide it back out so edges do not darken.
        const o = ((y + oy) * width + x + ox) * 4;
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
        out[o + 3] = Math.round((a / wsum) * 255);
      }
    }
  }
  return { width, height, data: out };
}

/** QOI (qoiformat.org), RGBA, sRGB. */
export function encodeQoi(img: Rgba): Buffer {
  const { width, height, data } = img;
  const out = Buffer.alloc(14 + width * height * 5 + 8);
  out.write("qoif", 0, "latin1");
  out.writeUInt32BE(width, 4);
  out.writeUInt32BE(height, 8);
  out[12] = 4;
  out[13] = 0;
  let p = 14;
  const index = new Uint8Array(64 * 4);
  let pr = 0, pg = 0, pb = 0, pa = 255;
  let run = 0;
  const n = width * height;
  const signed = (v: number) => ((v + 256) & 255) - (((v + 256) & 255) > 127 ? 256 : 0);
  for (let px = 0; px < n; px++) {
    const i = px * 4;
    const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!, a = data[i + 3]!;
    if (r === pr && g === pg && b === pb && a === pa) {
      run++;
      if (run === 62 || px === n - 1) {
        out[p++] = 0xc0 | (run - 1);
        run = 0;
      }
      continue;
    }
    if (run > 0) {
      out[p++] = 0xc0 | (run - 1);
      run = 0;
    }
    const h = (r * 3 + g * 5 + b * 7 + a * 11) % 64;
    if (index[h * 4] === r && index[h * 4 + 1] === g && index[h * 4 + 2] === b && index[h * 4 + 3] === a) {
      out[p++] = h;
    } else {
      index[h * 4] = r;
      index[h * 4 + 1] = g;
      index[h * 4 + 2] = b;
      index[h * 4 + 3] = a;
      if (a === pa) {
        const sr = signed(r - pr), sg = signed(g - pg), sb = signed(b - pb);
        const lr = signed(sr - sg), lb = signed(sb - sg);
        if (sr >= -2 && sr <= 1 && sg >= -2 && sg <= 1 && sb >= -2 && sb <= 1) {
          out[p++] = 0x40 | ((sr + 2) << 4) | ((sg + 2) << 2) | (sb + 2);
        } else if (sg >= -32 && sg <= 31 && lr >= -8 && lr <= 7 && lb >= -8 && lb <= 7) {
          out[p++] = 0x80 | (sg + 32);
          out[p++] = ((lr + 8) << 4) | (lb + 8);
        } else {
          out[p++] = 0xfe;
          out[p++] = r;
          out[p++] = g;
          out[p++] = b;
        }
      } else {
        out[p++] = 0xff;
        out[p++] = r;
        out[p++] = g;
        out[p++] = b;
        out[p++] = a;
      }
    }
    pr = r; pg = g; pb = b; pa = a;
  }
  out.set([0, 0, 0, 0, 0, 0, 0, 1], p);
  p += 8;
  return out.subarray(0, p);
}

function encodePng(img: Rgba): Buffer {
  const png = new PNG({ width: img.width, height: img.height });
  png.data = Buffer.from(img.data);
  return PNG.sync.write(png);
}

function block(spec: ThumbSpec, picture: Rgba): string {
  // No JPEG encoder here: a JPG request is answered with a PNG, labelled as one.
  const format: ThumbFormat = spec.format === "QOI" ? "QOI" : "PNG";
  const fitted = fitPicture(picture, spec.width, spec.height);
  const b64 = (format === "QOI" ? encodeQoi(fitted) : encodePng(fitted)).toString("base64");
  const tag = format === "PNG" ? "thumbnail" : `thumbnail_${format}`;
  const lines = [";", `; ${tag} begin ${spec.width}x${spec.height} ${b64.length}`];
  for (let i = 0; i < b64.length; i += LINE) lines.push(`; ${b64.slice(i, i + LINE)}`);
  lines.push(`; ${tag} end`, ";");
  return lines.join("\n") + "\n";
}

/**
 * Put a picture into the G-code file as thumbnail blocks, one per size asked
 * for. The file is rewritten without reading it whole. Answers how many
 * blocks went in: none when the file already has some, or nothing was asked.
 */
export async function addThumbnails(gcodePath: string, picturePng: Uint8Array, specs: ThumbSpec[]): Promise<number> {
  if (specs.length === 0) return 0;
  const size = fs.statSync(gcodePath).size;
  const head = readRange(gcodePath, 0, Math.min(size, HEAD_BYTES)).toString("latin1");
  if (HAS_BLOCK.test(head)) return 0;
  const decoded = PNG.sync.read(Buffer.from(picturePng));
  const picture: Rgba = { width: decoded.width, height: decoded.height, data: decoded.data };
  const text = specs.map((s) => block(s, picture)).join("");
  // latin1 keeps one character per byte, so the index is a byte offset.
  const at = insertionPoint(head);
  const tmp = `${gcodePath}.thumbs`;
  try {
    const out = fs.createWriteStream(tmp);
    out.write(head.slice(0, at), "latin1");
    out.write(text, "latin1");
    await pipeline(fs.createReadStream(gcodePath, { start: at }), out);
    fs.renameSync(tmp, gcodePath);
  } catch (error) {
    fs.rmSync(tmp, { force: true });
    throw error;
  }
  return specs.length;
}

/**
 * The thumbnail step of a send: never throws. A missing or broken picture, or
 * any trouble with the file, is a warning and the G-code goes without.
 * `defaults` are used when the profile asked for no sizes.
 */
export async function addPlateThumbnails(gcodePath: string, picturePath: string | null, defaults: ThumbSpec[]): Promise<void> {
  try {
    if (!picturePath) return;
    const asked = readThumbnailSpecs(gcodePath);
    const specs = asked.length > 0 ? asked : defaults;
    if (specs.length === 0) return;
    await addThumbnails(gcodePath, fs.readFileSync(picturePath), specs);
  } catch (error) {
    console.warn("[send] the plate picture could not be added to the G-code; sending without it:", (error as Error).message);
  }
}
