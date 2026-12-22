import { readFileSync, writeFileSync } from "node:fs";

import { unzipSync } from "fflate";

/** Both slicers keep the plate's G-code inside the sliced 3MF; Klipper and Prusa printers want it as a plain file. */
export function extractGcode(threeMfPath: string, outPath: string, plate = 1) {
  const name = `Metadata/plate_${plate}.gcode`;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(readFileSync(threeMfPath)), { filter: (f) => f.name === name });
  } catch {
    throw new Error("The sliced file could not be opened. Slice the plate again.");
  }
  const gcode = files[name];
  if (!gcode) throw new Error(`The sliced file has no G-code for plate ${plate}. Slice the plate again.`);
  writeFileSync(outPath, gcode);
}
