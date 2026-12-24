/** Bambu's error numbers in words: print_error and HMS, as the printer cards and history show them. */
import { describe, expect, it } from "vitest";

import { bambuAlerts, hmsAlert, printErrorAlert } from "@server/bambu/errors";
import { alertsOf, type PrinterState } from "@shared/printer-state";

describe("Bambu print errors", () => {
  it("says what the AI print monitor and a run-out mean", () => {
    expect(printErrorAlert(0x03008003)?.words).toMatch(/Spaghetti/);
    expect(printErrorAlert(0x07008011)?.words).toMatch(/AMS filament ran out/);
  });

  it("is no trouble for nothing, or for a cancel", () => {
    expect(printErrorAlert(0)).toBeNull();
    expect(printErrorAlert(0x0300400c)).toBeNull();
  });

  it("still says something for a code it does not know", () => {
    expect(printErrorAlert(0x7fff7fff)?.words).toMatch(/7FFF-7FFF/);
  });
});

describe("Bambu HMS", () => {
  it("leaves out the info level and grades the rest", () => {
    expect(hmsAlert({ attr: 0x07002000, code: 0x00040001 })).toBeNull();
    expect(hmsAlert({ attr: 0x07002000, code: 0x00020001 })?.level).toBe("error");
    expect(hmsAlert({ attr: 0x07002000, code: 0x00030001 })?.level).toBe("warning");
    expect(hmsAlert({ attr: 0x07002000, code: 0x00020001 })?.code).toBe("0700_2000_0002_0001");
  });

  it("shows a leftover print_error only while a print is on", () => {
    expect(bambuAlerts({ gcode_state: "PAUSE", print_error: 0x03008003, hms: [] })).toHaveLength(1);
    expect(bambuAlerts({ gcode_state: "IDLE", print_error: 0x03008003, hms: [] })).toHaveLength(0);
  });
});

describe("alerts of a printer", () => {
  const base = { connection: "online", error: null, alerts: [] } as unknown as PrinterState;
  it("adds Klipper's or PrusaLink's error words, and nothing while it cannot be reached", () => {
    expect(alertsOf({ ...base, error: "MCU shutdown" }).map((a) => a.words)).toEqual(["MCU shutdown"]);
    expect(alertsOf({ ...base, connection: "error", error: "bad password" })).toEqual([]);
  });
});
