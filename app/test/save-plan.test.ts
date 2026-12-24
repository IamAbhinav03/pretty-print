import { describe, expect, it } from "vitest";

import { cannotSend, printerProblem } from "@client/pages/plate/words";
import { stepFor, type TabNow } from "@client/pages/plate-builder/save-plan";
import type { PrinterView } from "@shared/api";
import type { PrinterState } from "@shared/printer-state";

const saved = (status: NonNullable<TabNow["plate"]>["status"], hasFile: boolean, more: Partial<TabNow> = {}): TabNow => ({
  code: "P-AAAAA",
  plate: { status, hasFile, name: "Hooks" },
  changed: false,
  name: "Hooks",
  ...more,
});

describe("what Save, Slice and Send to print do to a tab", () => {
  it("makes a plate that has not been saved", () => {
    for (const after of ["save", "slice", "send"] as const) expect(stepFor({ code: null, plate: null, changed: true, name: "" }, after)).toEqual({ do: "create", rename: false });
  });
  it("saves a changed plate again, whatever was asked", () => {
    for (const after of ["save", "slice", "send"] as const) expect(stepFor(saved("ready", true, { changed: true }), after).do).toBe("update");
  });
  it("saves again while the plate is not known yet", () => {
    expect(stepFor({ code: "P-AAAAA", plate: null, changed: false, name: "Hooks" }, "slice").do).toBe("update");
  });
  it("leaves an unchanged plate alone on Save, even a sliced one", () => {
    expect(stepFor(saved("draft", false), "save").do).toBe("keep");
    expect(stepFor(saved("ready", true), "save").do).toBe("keep");
  });
  it("slices an unchanged draft, or one whose slicing failed, as it is", () => {
    expect(stepFor(saved("draft", false), "slice").do).toBe("slice");
    expect(stepFor(saved("failed", false), "slice").do).toBe("slice");
    expect(stepFor(saved("draft", false), "send").do).toBe("slice");
  });
  it("does not slice again what is slicing or sliced", () => {
    expect(stepFor(saved("slicing", false), "slice").do).toBe("keep");
    expect(stepFor(saved("ready", true), "slice").do).toBe("keep");
  });
  it("slices a demo plate that only pretends to be ready", () => {
    expect(stepFor(saved("ready", false), "slice").do).toBe("update");
  });
  it("sends a sliced plate as it is", () => {
    expect(stepFor(saved("ready", true), "send").do).toBe("send");
  });
  it("saves a plate still slicing, or whose print failed, again to send it", () => {
    expect(stepFor(saved("slicing", false), "send").do).toBe("update");
    expect(stepFor(saved("failed", true), "send").do).toBe("update");
  });
  it("renames on the side when only the name changed", () => {
    expect(stepFor(saved("draft", false, { name: "Big hooks" }), "save")).toEqual({ do: "keep", rename: true });
    expect(stepFor(saved("ready", true, { name: "  Hooks " }), "send")).toEqual({ do: "send", rename: false });
    // A blank box means Untitled.
    expect(stepFor(saved("draft", false, { name: "", plate: { status: "draft", hasFile: false, name: "Untitled" } }), "save").rename).toBe(false);
  });
});

const live = (more: Partial<PrinterState> = {}): PrinterState => ({
  connection: "online",
  error: null,
  lastReportAt: 0,
  gcodeState: "IDLE",
  percent: null,
  remainingMinutes: null,
  layer: null,
  totalLayers: null,
  subtask: null,
  printError: null,
  nozzleTemp: null,
  bedTemp: null,
  trays: [],
  trayNow: null,
  commandsAllowed: true,
  ...more,
});

const printer = (more: Partial<PrinterView> = {}): PrinterView => ({
  id: "1",
  code: "M-AAAA",
  name: "P2S",
  model: "Bambu Lab P2S",
  brand: "Bambu Lab",
  engine: "bambu",
  link: "bambu",
  nozzle: "0.4",
  nozzles: ["0.4"],
  reportsNozzle: true,
  machinePreset: "Bambu Lab P2S 0.4 nozzle",
  accent: "yellow",
  look: { base: "bambu-p2", extruders: 1, ams: true, spools: 0 },
  bed: { name: "Bambu Lab P2S", width: 256, depth: 256, height: 256, excludeAreas: [], keepClearAreas: [] },
  bedType: "Textured PEI Plate",
  host: "10.0.0.2",
  serial: "X",
  hasAccessCode: true,
  hasApiKey: false,
  port: null,
  cameraUrl: null,
  maintenance: { on: false, note: null, since: null },
  configured: true,
  canSend: true,
  live: live(),
  job: null,
  lastOutside: null,
  ...more,
});

describe("what stops a plate going to a printer", () => {
  it("lets a free printer, or one not known yet, take it", () => {
    expect(cannotSend(printer(), "P2S")).toBeNull();
    expect(cannotSend(undefined, "P2S")).toBeNull();
  });
  it("stops at a printer that is not set up, not answering or not taking commands", () => {
    expect(cannotSend(printer({ configured: false }), "P2S")).toMatch(/not set up/);
    expect(cannotSend(printer({ live: live({ connection: "offline" }) }), "P2S")).toMatch(/not answering/);
    expect(cannotSend(printer({ live: null }), "P2S")).toMatch(/connecting/);
    expect(cannotSend(printer({ live: live({ commandsAllowed: false }) }), "P2S")).toMatch(/Developer Mode/);
  });
  it("only warns about a busy printer: it may be free once the plate is sliced", () => {
    const busy = printer({ live: live({ gcodeState: "RUNNING" }) });
    expect(cannotSend(busy, "P2S")).toBeNull();
    expect(printerProblem(busy, "P2S")).toMatch(/busy/);
  });
});
