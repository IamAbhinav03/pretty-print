/** Earlier prints brought in from Moonraker's job history and Bambu's cloud. */
import { describe, expect, it } from "vitest";

import { alreadyRecorded, fromBambuTask, fromMoonrakerJob, nameOfFile } from "@server/history/import-map";

// As November (a Voron) answered /server/history/list.
const november = {
  job_id: "00053A",
  filename: "dhivya/tophot_pt2_x1_ABS_1h17m.gcode",
  status: "completed",
  start_time: 1782802661.5176182,
  end_time: 1782807980.248059,
  print_duration: 4874.68,
  filament_used: 8775.78,
  metadata: { filament_type: "ABS", filament_colors: ["#000000"], filament_total: 8738.58, filament_weight_total: 21.86, filament_weights: [21.86] },
};

describe("Moonraker jobs", () => {
  it("become printed runs with the file's filament and the grams really pulled", () => {
    const run = fromMoonrakerJob(november)!;
    expect(run.key).toBe("moonraker:00053A");
    expect(run.name).toBe("tophot_pt2_x1_ABS_1h17m");
    expect(run.status).toBe("printed");
    expect(run.filaments).toEqual([{ type: "ABS", colourHex: "#000000", grams: 21.86 }]);
    expect(run.gramsUsed).toBe(22);
    expect(run.startedAt.toISOString()).toBe(new Date(1782802661517).toISOString());
  });

  it("does not take an end of 0 (1970) for real", () => {
    const run = fromMoonrakerJob({ ...november, end_time: 0, total_duration: 1200 })!;
    expect(run.endedAt!.getTime() - run.startedAt.getTime()).toBe(1_200_000);
    expect(fromMoonrakerJob({ ...november, end_time: 0, total_duration: 0 })!.endedAt).toBeNull();
  });

  it("says why a failed one failed, and leaves a running one to the recorder", () => {
    expect(fromMoonrakerJob({ ...november, status: "klippy_shutdown" })!.error).toMatch(/Klipper shut down/);
    expect(fromMoonrakerJob({ ...november, status: "cancelled" })!.status).toBe("cancelled");
    expect(fromMoonrakerJob({ ...november, status: "in_progress" })).toBeNull();
  });
});

describe("Bambu cloud tasks", () => {
  const task = {
    id: 123456,
    title: "Benchy",
    designTitle: "3DBenchy",
    plateName: "Plate 1",
    status: 2,
    startTime: "2026-03-01T10:00:00Z",
    endTime: "2026-03-01T11:00:00Z",
    weight: 14.2,
    deviceId: "22E8BJ5A1200000",
    amsDetailMapping: [{ ams: 0, sourceColor: "FF0000FF", targetColor: "161616FF", filamentType: "PLA", targetFilamentType: "PLA", weight: 14.2 }],
  };

  it("take the tray it really printed from", () => {
    const run = fromBambuTask(task)!;
    expect(run.key).toBe("bambu-cloud:123456");
    expect(run.name).toBe("Benchy · Plate 1");
    expect(run.status).toBe("printed");
    expect(run.filaments).toEqual([{ type: "PLA", colourHex: "#161616", grams: 14.2 }]);
  });

  it("map the cloud's status numbers, skipping prints still going", () => {
    expect(fromBambuTask({ ...task, status: 3 })!.status).toBe("failed");
    expect(fromBambuTask({ ...task, status: 4 })).toBeNull();
    expect(fromBambuTask({ ...task, status: 5 })!.status).toBe("cancelled");
  });
});

describe("not twice", () => {
  it("spots a print the recorder already has, by file or name, started within ten minutes", () => {
    const run = fromMoonrakerJob({ ...november, filename: "P-MDCRF.gcode" })!;
    const at = run.startedAt;
    expect(alreadyRecorded(run, [{ name: "Untitled", file: "P-MDCRF.gcode", startedAt: new Date(at.getTime() + 60_000) }])).toBe(true);
    expect(alreadyRecorded(run, [{ name: "benchy", file: "P-MDCRF", startedAt: new Date(at.getTime() - 120_000) }])).toBe(true);
    expect(alreadyRecorded(run, [{ name: "Untitled", file: "P-MDCRF.gcode", startedAt: new Date(at.getTime() + 3600_000) }])).toBe(false);
  });

  it("names files as the recorder does", () => {
    expect(nameOfFile("a/b/Part_PLA_1h.gcode")).toBe("Part_PLA_1h");
    expect(nameOfFile("Gear.bgcode")).toBe("Gear");
  });
});
