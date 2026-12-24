/** What outside prints say about their filament: Moonraker metadata, Prusa .bgcode heads and G-code tails. */
import { describe, expect, it } from "vitest";

import { parseBgcodeHead, parseGcodeTail, parseMoonrakerMetadata, withLoadedFilament } from "@server/history/details";

describe("Moonraker metadata", () => {
  it("leaves out the loaded slots a multi-tool print never uses (Snapmaker U1)", () => {
    const answer = {
      result: {
        filament_type: "PLA;ABS;PETG;PETG",
        filament_colour: "#8BD5EEFF;#0078BF;#FFFFFF;#00C1AE",
        filament_weight: [1.35, 0.0, 0.0, 0.0],
        filament_used_mm: [452.19, 0.0, 0.0, 0.0],
        filament_weight_total: 1.35,
      },
    };
    expect(parseMoonrakerMetadata(answer)?.filaments).toEqual([{ type: "PLA", colourHex: "#8bd5ee", grams: 1.35 }]);
    // The kept details name only the slot it used, not the slicer's other three.
    expect(parseMoonrakerMetadata({ result: { ...answer.result, filament_name: 'Snapmaker PLA SnapSpeed @U1";"Generic ABS";"Generic PETG";"Generic PETG' } })?.raw).toMatchObject({
      slots_used: [1],
      filament_type: ["PLA"],
      filament_name: ["Snapmaker PLA SnapSpeed @U1"],
      filament_colors: ["#8BD5EEFF"],
      filament_weight: [1.35],
    });
  });

  it("keeps every slot when the file gives no per-slot numbers", () => {
    const d = parseMoonrakerMetadata({ result: { filament_type: "PLA;PETG", filament_colors: "#ff0000;#00ff00", filament_weight_total: 4 } });
    expect(d?.filaments?.map((f) => f.type)).toEqual(["PLA", "PETG"]);
  });
});

describe("what a U1 really has loaded", () => {
  // The U1's print_task_config as it answered: PLA in toolheads 1, 3 and 4, nothing in 2.
  const config = {
    result: {
      status: {
        print_task_config: {
          filament_vendor: ["Snapmaker", "NONE", "Generic", "Generic"],
          filament_type: ["PLA", "NONE", "PLA", "PLA"],
          filament_color_rgba: ["8BD5EEFF", "FFFFFFFF", "F8F81CFF", "8E24AAFF"],
          filament_exist: [true, false, true, true],
          extruder_map_table: [0, 1, 2, 3, 0, 0],
        },
      },
    },
  };

  it("takes the type and colour from the toolhead, not the slicer's profile name", () => {
    const sliced = parseMoonrakerMetadata({
      result: { filament_type: "PLA;ABS;PETG;PETG", filament_colour: "#8BD5EE;#0078BF;#FFFFFF;#00C1AE", filament_weight: [0, 0, 2.5, 0], filament_weight_total: 2.5 },
    })!;
    expect(sliced.filaments).toEqual([{ type: "PETG", colourHex: "#ffffff", grams: 2.5 }]);
    expect(withLoadedFilament(sliced, config).filaments).toEqual([{ type: "PLA", colourHex: "#f8f81c", grams: 2.5 }]);
  });

  it("keeps the file's word for an empty toolhead, or when the printer does not say", () => {
    const sliced = parseMoonrakerMetadata({ result: { filament_type: "PLA;ABS", filament_colour: "#8BD5EE;#0078BF", filament_weight: [0, 1], filament_weight_total: 1 } })!;
    expect(withLoadedFilament(sliced, config).filaments).toEqual([{ type: "ABS", colourHex: "#0078bf", grams: 1 }]);
    expect(withLoadedFilament(sliced, null).filaments).toEqual(sliced.filaments);
  });
});

describe("Prusa files", () => {
  // The first bytes of a real PrusaSlicer .bgcode from the Core One: file metadata, then printer metadata.
  const head = Buffer.from("R0NERQEAAAABAAAAAAA+AAAAAABQcm9kdWNlcj1QcnVzYVNsaWNlciAyLjUuNApQcm9kdWNlZCBvbj0yMDI2LTEyLTI0IGF0IDIxOjI5OjAyCoKiNkgDAAAASgEAAAAAcHJpbnRlcl9tb2RlbD1QcnVzYSBDT1JFIE9uZQpmaWxhbWVudF90eXBlPVBMQSsKbm96emxlX2RpYW1ldGVyPTAuNApicmltX3dpZHRoPTUKbGF5ZXJfaGVpZ2h0PTAuMgp0ZW1wZXJhdHVyZT00NQppcm9uaW5nPTAKc3VwcG9ydF9tYXRlcmlhbD0tMQptYXhfbGF5ZXJfej0yMy42CmV4dHJ1ZGVyX2NvbG91cj0jMDAwMDAwCmZpbGFtZW50IHVzZWQgW21tXT0xMTA1MC43MwpmaWxhbWVudCB1c2VkIFtjbTNdPTI2LjU4CmZpbGFtZW50IHVzZWQgW2ddPTMyLjk2CmZpbGFtZW50IGNvc3Q9MC42Ngplc3RpbWF0ZWQgcHJpbnRpbmcgdGltZSAobm9ybWFsIG1vZGUpPTFoIDIybSAyMXMK1wmC6AUAAACrAAAAAgAQABAAcW9pZgAAABAAAAAQBAAA9g==", "base64");

  it("reads filament type and grams from a .bgcode's printer metadata", () => {
    expect(parseBgcodeHead(new Uint8Array(head))?.filaments).toEqual([{ type: "PLA+", colourHex: null, grams: 32.96 }]);
    expect(parseBgcodeHead(new Uint8Array(head))?.gramsEstimated).toBe(32.96);
  });

  it("gives null for a head cut short or not a .bgcode", () => {
    expect(parseBgcodeHead(new Uint8Array(head.subarray(0, 100)))).toBeNull();
    expect(parseBgcodeHead(new TextEncoder().encode("; plain gcode"))).toBeNull();
  });

  it("reads a plain G-code's tail, leaving out unused extruders", () => {
    const tail = '; filament used [g] = 1.2, 0.0\n; filament_type = PLA;PETG\n; extruder_colour = "#FF0000";""\n; total filament used [g] = 1.2\n';
    expect(parseGcodeTail(tail)?.filaments).toEqual([{ type: "PLA", colourHex: "#ff0000", grams: 1.2 }]);
  });
});
