import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { writeFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { extractGcode } from "../src/server/links/gcode-file";
import { prusaState } from "../src/server/links/prusalink";

const status = (state: string, extra = {}) => ({ printer: { state, temp_nozzle: 215.2, target_nozzle: 215, temp_bed: 60, target_bed: 60 }, ...extra });

describe("prusaState", () => {
  it("maps idle", () => {
    const s = prusaState(status("IDLE"));
    expect(s.gcodeState).toBe("IDLE");
    expect(s.error).toBeNull();
    expect(s.nozzleTemp).toBe(215.2);
    expect(s.bedTarget).toBe(60);
  });
  it("maps printing with progress and the job name", () => {
    const s = prusaState(status("PRINTING"), { id: 7, progress: 42, time_remaining: 1800, file: { name: "P-AB12CD.gcode" } });
    expect(s.gcodeState).toBe("RUNNING");
    expect(s.percent).toBe(42);
    expect(s.remainingMinutes).toBe(30);
    expect(s.subtask).toBe("P-AB12CD");
  });
  it("prefers display_name over the short 8.3 name", () => {
    expect(prusaState(status("PRINTING"), { file: { name: "P-AB12~1.GCO", display_name: "P-AB12CD.gcode" } }).subtask).toBe("P-AB12CD");
  });

  it("falls back to display_name", () => {
    expect(prusaState(status("PRINTING"), { file: { display_name: "box.bgcode" } }).subtask).toBe("box");
  });
  it("maps paused, finished and stopped", () => {
    expect(prusaState(status("PAUSED")).gcodeState).toBe("PAUSE");
    expect(prusaState(status("FINISHED")).gcodeState).toBe("FINISH");
    expect(prusaState(status("STOPPED")).gcodeState).toBe("FAILED");
  });
  it("maps attention to a pause with a message", () => {
    const s = prusaState(status("ATTENTION"));
    expect(s.gcodeState).toBe("PAUSE");
    expect(s.error).toBe("It needs attention at the printer.");
  });
  it("maps an error to FAILED with a message", () => {
    const s = prusaState(status("ERROR"));
    expect(s.gcodeState).toBe("FAILED");
    expect(s.error).toBeTruthy();
  });
});

describe("extractGcode", () => {
  const dir = mkdtempSync(join(tmpdir(), "links-"));
  it("writes plate 1's G-code to a plain file", () => {
    const threeMf = join(dir, "a.3mf");
    writeFileSync(threeMf, zipSync({ "Metadata/plate_1.gcode": strToU8("G28\nG1 X1\n"), "3D/3dmodel.model": strToU8("<model/>") }));
    const out = join(dir, "a.gcode");
    extractGcode(threeMf, out);
    expect(readFileSync(out, "utf8")).toBe("G28\nG1 X1\n");
  });
  it("says so when the G-code is missing", () => {
    const threeMf = join(dir, "b.3mf");
    writeFileSync(threeMf, zipSync({ "3D/3dmodel.model": strToU8("<model/>") }));
    expect(() => extractGcode(threeMf, join(dir, "b.gcode"))).toThrow(/no G-code/);
  });
});
