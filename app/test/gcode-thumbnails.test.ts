import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { PNG } from "pngjs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { addPlateThumbnails, addThumbnails, encodeQoi, fitPicture, insertionPoint, thumbnailSpecs } from "@server/links/gcode-thumbnails";

const dirs: string[] = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "thumbs-"));
  dirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function picture(w = 64, h = 32) {
  const png = new PNG({ width: w, height: h });
  for (let i = 0; i < w * h; i++) png.data.set([200, 40, 40, 255], i * 4);
  return PNG.sync.write(png);
}

const GCODE = "; HEADER_BLOCK_START\n; generated\n; HEADER_BLOCK_END\n\nG28\nG1 X1\n; CONFIG_BLOCK_START\n; thumbnails = 48x48/PNG, 300x300/PNG\n; CONFIG_BLOCK_END\n";

function decodeQoi(b: Buffer) {
  const w = b.readUInt32BE(4), h = b.readUInt32BE(8);
  const out = new Uint8Array(w * h * 4);
  const idx = new Uint8Array(256);
  let r = 0, g = 0, bl = 0, a = 255, p = 14, run = 0;
  for (let px = 0; px < w * h; px++) {
    if (run > 0) run--;
    else {
      const t = b[p++]!;
      if (t === 0xfe) { r = b[p++]!; g = b[p++]!; bl = b[p++]!; }
      else if (t === 0xff) { r = b[p++]!; g = b[p++]!; bl = b[p++]!; a = b[p++]!; }
      else if ((t & 0xc0) === 0) { r = idx[t * 4]!; g = idx[t * 4 + 1]!; bl = idx[t * 4 + 2]!; a = idx[t * 4 + 3]!; }
      else if ((t & 0xc0) === 0x40) { r = (r + ((t >> 4) & 3) - 2) & 255; g = (g + ((t >> 2) & 3) - 2) & 255; bl = (bl + (t & 3) - 2) & 255; }
      else if ((t & 0xc0) === 0x80) {
        const t2 = b[p++]!; const dg = (t & 63) - 32;
        r = (r + dg - 8 + ((t2 >> 4) & 15)) & 255; g = (g + dg) & 255; bl = (bl + dg - 8 + (t2 & 15)) & 255;
      } else run = t & 63;
      const hh = (r * 3 + g * 5 + bl * 7 + a * 11) % 64;
      idx.set([r, g, bl, a], hh * 4);
    }
    out.set([r, g, bl, a], px * 4);
  }
  return { w, h, out };
}

describe("thumbnail specs", () => {
  it("reads the Orca style", () => {
    expect(thumbnailSpecs(GCODE)).toEqual([{ width: 48, height: 48, format: "PNG" }, { width: 300, height: 300, format: "PNG" }]);
    expect(thumbnailSpecs("; thumbnails = 32x32/QOI, 100x100/JPG, 10x10")).toEqual([
      { width: 32, height: 32, format: "QOI" }, { width: 100, height: 100, format: "JPG" }, { width: 10, height: 10, format: "PNG" },
    ]);
  });
  it("reads the older style with a separate format", () => {
    expect(thumbnailSpecs("; thumbnails_format = QOI\n; thumbnails = 16x16,313x173\n")).toEqual([
      { width: 16, height: 16, format: "QOI" }, { width: 313, height: 173, format: "QOI" },
    ]);
  });
  it("is empty when nothing is asked", () => {
    expect(thumbnailSpecs("G28\n; something = 1\n")).toEqual([]);
  });
});

describe("insertion point", () => {
  it("is after the header block end, else after the opening comments", () => {
    expect(GCODE.slice(insertionPoint(GCODE)).startsWith("\nG28")).toBe(true);
    expect(insertionPoint("; a\n; b\nG28\n")).toBe(8);
    expect(insertionPoint("G28\n")).toBe(0);
  });
});

describe("fitPicture", () => {
  it("keeps the shape and centres on a clear canvas", () => {
    const out = fitPicture({ width: 64, height: 32, data: PNG.sync.read(picture()).data }, 16, 16);
    expect([out.width, out.height, out.data.length]).toEqual([16, 16, 1024]);
    expect(out.data[3]).toBe(0); // top-left corner is clear
    expect(out.data[(8 * 16 + 8) * 4 + 3]).toBe(255); // middle is the picture
    expect(out.data[(8 * 16 + 8) * 4]).toBe(200);
  });
  it("scales up too", () => {
    const out = fitPicture({ width: 4, height: 4, data: new Uint8Array(64).fill(255) }, 10, 10);
    expect(out.data[(5 * 10 + 5) * 4 + 3]).toBe(255);
  });
});

describe("QOI", () => {
  it("round trips", () => {
    const w = 37, h = 23;
    const data = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) data.set(i % 50 < 20 ? [0, 0, 0, 0] : [(i * 7) & 255, (i * 13) & 255, (i >> 2) & 255, i % 3 === 0 ? 128 : 255], i * 4);
    const back = decodeQoi(encodeQoi({ width: w, height: h, data }));
    expect([back.w, back.h]).toEqual([w, h]);
    expect(Buffer.from(back.out).equals(Buffer.from(data))).toBe(true);
  });
});

describe("addThumbnails", () => {
  it("writes blocks after the header, 78-char lines, decodable, once only", async () => {
    const file = path.join(tmp(), "a.gcode");
    fs.writeFileSync(file, GCODE);
    const specs = thumbnailSpecs(GCODE);
    expect(await addThumbnails(file, picture(), specs)).toBe(2);
    const text = fs.readFileSync(file, "latin1");
    expect(text.startsWith("; HEADER_BLOCK_START\n; generated\n; HEADER_BLOCK_END\n;\n; thumbnail begin 48x48 ")).toBe(true);
    expect(text.endsWith("G28\nG1 X1\n; CONFIG_BLOCK_START\n; thumbnails = 48x48/PNG, 300x300/PNG\n; CONFIG_BLOCK_END\n")).toBe(true);
    for (const m of text.matchAll(/^; thumbnail begin (\d+)x(\d+) (\d+)\n((?:; .*\n)+?); thumbnail end\n;\n/gm)) {
      const lines = m[4]!.trimEnd().split("\n").map((l) => l.slice(2));
      lines.slice(0, -1).forEach((l) => expect(l.length).toBe(78));
      const b64 = lines.join("");
      expect(b64.length).toBe(Number(m[3]));
      const png = PNG.sync.read(Buffer.from(b64, "base64"));
      expect([png.width, png.height]).toEqual([Number(m[1]), Number(m[2])]);
    }
    expect((text.match(/thumbnail begin/g) ?? []).length).toBe(2);
    // Idempotent.
    const before = fs.readFileSync(file);
    expect(await addThumbnails(file, picture(), specs)).toBe(0);
    expect(fs.readFileSync(file).equals(before)).toBe(true);
  });
  it("writes QOI blocks with their own tag, and PNG for a JPG request", async () => {
    const file = path.join(tmp(), "b.gcode");
    fs.writeFileSync(file, "G28\n");
    await addThumbnails(file, picture(), [{ width: 16, height: 16, format: "QOI" }, { width: 16, height: 16, format: "JPG" }]);
    const text = fs.readFileSync(file, "latin1");
    expect(text).toContain("; thumbnail_QOI begin 16x16 ");
    expect(text).toContain("; thumbnail_QOI end");
    expect(text).toContain("; thumbnail begin 16x16 ");
    expect(text.endsWith("G28\n")).toBe(true);
  });
});

describe("addPlateThumbnails", () => {
  it("never throws on a broken picture and leaves the file alone", async () => {
    const dir = tmp();
    const file = path.join(dir, "c.gcode");
    const bad = path.join(dir, "bad.png");
    fs.writeFileSync(file, GCODE);
    fs.writeFileSync(bad, "not a png");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(addPlateThumbnails(file, bad, [])).resolves.toBeUndefined();
    await expect(addPlateThumbnails(file, path.join(dir, "missing.png"), [])).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
    expect(fs.readFileSync(file, "utf8")).toBe(GCODE);
    expect(fs.readdirSync(dir).sort()).toEqual(["bad.png", "c.gcode"]);
  });
  it("uses the defaults when the profile asked for nothing", async () => {
    const dir = tmp();
    const file = path.join(dir, "d.gcode");
    const pic = path.join(dir, "p.png");
    fs.writeFileSync(file, "; HEADER_BLOCK_END\nG28\n");
    fs.writeFileSync(pic, picture());
    await addPlateThumbnails(file, pic, [{ width: 32, height: 32, format: "PNG" }]);
    expect(fs.readFileSync(file, "latin1")).toContain("; thumbnail begin 32x32 ");
  });
});
