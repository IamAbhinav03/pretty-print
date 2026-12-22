import { strToU8, strFromU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import {
  LARGE_NAME,
  NO_LIGHT_NAME,
  SMALL_NAME,
  ZipError,
  addPrinterPictures,
  crc32,
  pngSize,
  printerPictureProblem,
  withPictureRelationships,
  withThumbnailKeys,
  withPngType,
} from "@server/bambu/printer-picture";

/** A PNG header that says width × height; enough for the size check and to tell files apart. */
function png(width: number, height: number, tag = 0): Uint8Array {
  const bytes = new Uint8Array(40);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  bytes[39] = tag;
  return bytes;
}

const TYPES_WITHOUT_PNG = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
 <Default Extension="gcode" ContentType="text/x.gcode"/>
</Types>
`;

const RELS_LIKE_THE_CLI = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
 <Relationship Target="/Metadata/plate_1.png" Id="rel-2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail"/>
 <Relationship Target="/Metadata/plate_1.png" Id="rel-4" Type="http://schemas.bambulab.com/package/2021/cover-thumbnail-middle"/>
<Relationship Target="/Metadata/plate_1_small.png" Id="rel-5" Type="http://schemas.bambulab.com/package/2021/cover-thumbnail-small"/>
</Relationships>
`;

const GCODE = `; HEADER_BLOCK_START\n${"G1 X10 Y10 E0.5\n".repeat(4000)}; done\n`;

/** A tiny sliced plate, packed with a mix of methods like the slicer's. */
function plate(types = TYPES_WITHOUT_PNG, extra: Record<string, Uint8Array> = {}) {
  return zipSync({
    "[Content_Types].xml": strToU8(types),
    "3D/3dmodel.model": strToU8("<model/>"),
    "Metadata/plate_1.gcode": [strToU8(GCODE), { level: 6 }],
    "Metadata/plate_1.gcode.md5": [strToU8("ADAD074F2B0428F9195E324BC76AC7F5"), { level: 0 }],
    "Metadata/slice_info.config": strToU8("<config/>"),
    "_rels/.rels": strToU8(RELS_LIKE_THE_CLI),
    ...extra,
  });
}

/** Where an entry's raw (still compressed) bytes sit, read straight from the file. */
function rawEntry(zip: Uint8Array, name: string): Uint8Array {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = zip.length - 22;
  while (view.getUint32(end, true) !== 0x06054b50) end -= 1;
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i += 1) {
    const nameLength = view.getUint16(at + 28, true);
    const entryName = strFromU8(zip.subarray(at + 46, at + 46 + nameLength));
    if (entryName === name) {
      const local = view.getUint32(at + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      return zip.subarray(start, start + view.getUint32(at + 20, true));
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  throw new Error(`no ${name}`);
}

const pictures = { large: png(512, 512, 1), small: png(128, 128, 2) };

describe("addPrinterPictures", () => {
  it("keeps every entry, adds both pictures and a png content type", () => {
    const before = plate();
    const after = addPrinterPictures(before, pictures);
    const files = unzipSync(after);
    expect(Object.keys(files).sort()).toEqual(
      ["3D/3dmodel.model", "Metadata/plate_1.gcode", "Metadata/plate_1.gcode.md5", "Metadata/slice_info.config", "[Content_Types].xml", "_rels/.rels", LARGE_NAME, SMALL_NAME, NO_LIGHT_NAME].sort(),
    );
    expect(files[LARGE_NAME]).toEqual(pictures.large);
    expect(files[SMALL_NAME]).toEqual(pictures.small);
    expect(strFromU8(files["[Content_Types].xml"]!)).toContain('<Default Extension="png" ContentType="image/png"/>');
    expect(strFromU8(files["Metadata/plate_1.gcode"]!)).toBe(GCODE);
    expect(strFromU8(files["Metadata/plate_1.gcode.md5"]!)).toBe("ADAD074F2B0428F9195E324BC76AC7F5");
    expect(strFromU8(files["_rels/.rels"]!)).toBe(RELS_LIKE_THE_CLI);
  });

  it("copies the G-code and its .md5 byte for byte, compressed data and all", () => {
    const before = plate();
    const after = addPrinterPictures(before, pictures);
    for (const name of ["Metadata/plate_1.gcode", "Metadata/plate_1.gcode.md5", "_rels/.rels"]) {
      expect(rawEntry(after, name)).toEqual(rawEntry(before, name));
    }
  });

  it("stores the pictures without compression, with the right checksum", () => {
    const after = addPrinterPictures(plate(), pictures);
    expect(rawEntry(after, LARGE_NAME)).toEqual(pictures.large);
  });

  it("leaves a content-types file that already knows png as it is", () => {
    const types = TYPES_WITHOUT_PNG.replace("</Types>", ' <Default Extension="png" ContentType="image/png"/>\n</Types>');
    const before = plate(types);
    const after = addPrinterPictures(before, pictures);
    expect(rawEntry(after, "[Content_Types].xml")).toEqual(rawEntry(before, "[Content_Types].xml"));
  });

  it("replaces pictures that are already there instead of doubling them", () => {
    const before = plate(undefined, { [LARGE_NAME]: png(512, 512, 9), [SMALL_NAME]: png(128, 128, 9) });
    const once = addPrinterPictures(before, pictures);
    const twice = addPrinterPictures(once, { large: png(512, 512, 3), small: png(128, 128, 4) });
    const files = unzipSync(twice);
    expect(Object.keys(files).filter((n) => n.endsWith(".png"))).toHaveLength(3);
    expect(files[LARGE_NAME]![39]).toBe(3);
    expect(files[SMALL_NAME]![39]).toBe(4);
    expect(strFromU8(files["[Content_Types].xml"]!).match(/Extension="png"/g)).toHaveLength(1);
    expect(strFromU8(files["Metadata/plate_1.gcode"]!)).toBe(GCODE);
  });

  it("adds the picture relationships when the file has none", () => {
    const before = zipSync({
      "[Content_Types].xml": strToU8(TYPES_WITHOUT_PNG),
      "_rels/.rels": strToU8(RELS_LIKE_THE_CLI.replace(/ ?<Relationship Target="\/Metadata[^\n]*\n/g, "")),
      "Metadata/plate_1.gcode": strToU8(GCODE),
    });
    const rels = strFromU8(unzipSync(addPrinterPictures(before, pictures))["_rels/.rels"]!);
    expect(rels).toContain("cover-thumbnail-middle");
    expect(rels).toContain("cover-thumbnail-small");
    expect(rels).toContain('Target="/Metadata/plate_1_small.png"');
  });

  it("works on a Node Buffer inside a bigger one, and leaves it as it was", () => {
    const zip = plate();
    const pool = Buffer.alloc(zip.length + 64);
    pool.set(zip, 32);
    const input = pool.subarray(32, 32 + zip.length);
    const copy = Buffer.from(input);
    const files = unzipSync(addPrinterPictures(input, pictures));
    expect(input.equals(copy)).toBe(true);
    expect(Object.keys(files)).toContain("[Content_Types].xml");
    expect(strFromU8(files["Metadata/plate_1.gcode"]!)).toBe(GCODE);
  });

  it("refuses something that is not a zip", () => {
    expect(() => addPrinterPictures(strToU8("not a zip at all, just words"), pictures)).toThrow(ZipError);
  });
});

describe("the small helpers", () => {
  it("reads a PNG's size and checks it", () => {
    expect(pngSize(png(512, 512))).toEqual({ width: 512, height: 512 });
    expect(pngSize(strToU8("GIF89a and then some more bytes"))).toBeNull();
    expect(printerPictureProblem(png(512, 512), 512)).toBeNull();
    expect(printerPictureProblem(png(512, 400), 512)).toMatch(/512 × 512/);
    expect(printerPictureProblem(strToU8("x".repeat(40)), 128)).toMatch(/PNG/);
  });

  it("computes the zip checksum", () => {
    expect(crc32(strToU8("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it("only touches the XML when it needs to", () => {
    expect(withPngType('<Types><Default Extension="png" ContentType="image/png"/></Types>')).toBeNull();
    expect(withPngType("<Types>\n</Types>")).toContain('Extension="png"');
    expect(withPictureRelationships(RELS_LIKE_THE_CLI)).toBeNull();
  });
});

describe("naming the picture in the plate's settings", () => {
  const cli = `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <object id="2">
    <metadata key="name" value="J-J8XC6-1 M10 bolt"/>
  </object>
  <plate>
    <metadata key="plater_id" value="1"/>
    <metadata key="plater_name" value=""/>
    <metadata key="gcode_file" value="Metadata/plate_1.gcode"/>
  </plate>
  <assemble>
  </assemble>
</config>
`;

  it("adds thumbnail_file and thumbnail_no_light_file right after gcode_file, as Bambu Studio does", () => {
    const out = withThumbnailKeys(cli)!;
    expect(out).toContain(
      `    <metadata key="gcode_file" value="Metadata/plate_1.gcode"/>\n    <metadata key="thumbnail_file" value="Metadata/plate_1.png"/>\n    <metadata key="thumbnail_no_light_file" value="Metadata/plate_no_light_1.png"/>\n  </plate>`,
    );
    // Nothing else moves.
    expect(out.replace(/\n\s*<metadata key="thumbnail[^\n]*/g, "")).toBe(cli);
  });

  it("leaves settings that already name the picture alone, and ones without a plate", () => {
    expect(withThumbnailKeys(withThumbnailKeys(cli)!)).toBeNull();
    expect(withThumbnailKeys("<config></config>")).toBeNull();
  });
});
