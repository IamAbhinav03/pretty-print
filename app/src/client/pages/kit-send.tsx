import { useState } from "react";

import { Button } from "@client/ui/button";
import { Card } from "@client/ui/surface";
import type { PrinterView } from "@shared/api";
import type { AmsTray, PrinterState } from "@shared/printer-state";

import { SendOptionsDialog } from "./plate/send";

/*
 * The send dialog against made-up printers, for the design kit: an H2C with
 * a spool on each nozzle and a 0.6 mm left nozzle, and a P2S. Nothing is
 * sent: the dialog's Send only closes it, and with no plate code there is no
 * slicing again.
 */

const tray = (index: number, extruder: number, type: string | null, colour: string | null, name: string | null, remain: number | null, unit = Math.floor(index / 4)): AmsTray => ({
  index,
  unit,
  slot: index % 4,
  extruder,
  type,
  colour,
  infoIdx: null,
  remain,
  name,
});

const state = (over: Partial<PrinterState>): PrinterState => ({
  connection: "online",
  error: null,
  lastReportAt: 1,
  gcodeState: "IDLE",
  percent: null,
  remainingMinutes: null,
  layer: null,
  totalLayers: null,
  subtask: null,
  printError: null,
  nozzleTemp: 28,
  bedTemp: 25,
  trays: [],
  trayNow: null,
  commandsAllowed: true,
  ...over,
});

const H2C = {
  name: "H2C",
  link: "bambu",
  nozzle: "0.4",
  look: { base: "bambu-h2", extruders: 2, ams: true, spools: 0 },
  live: state({
    nozzles: [
      { id: 0, temp: 28, target: 0, diameter: 0.4 },
      { id: 1, temp: 27, target: 0, diameter: 0.6 },
    ],
    activeNozzle: 0,
    trays: [
      tray(0, 0, "PLA", "#E8E8E8", "PLA Basic", 80),
      tray(1, 0, "PLA", "#1C1C1C", "PLA Matte", 35),
      tray(2, 0, null, null, null, null),
      tray(4, 1, "PLA", "#2B5FD9", "PLA Basic", 60),
      tray(255, 0, "PETG", "#D93B2B", "PETG HF", null, -1),
    ],
  }),
} as unknown as PrinterView;

const H2C_SAME = { ...H2C, live: { ...H2C.live!, nozzles: [{ id: 0, temp: 28, target: 0, diameter: 0.4 }, { id: 1, temp: 27, target: 0, diameter: 0.4 }] } } as PrinterView;

const P2S = {
  name: "P2S",
  link: "bambu",
  nozzle: "0.4",
  look: { base: "bambu-p2", extruders: 1, ams: true, spools: 0 },
  live: state({
    nozzles: [{ id: 0, temp: 28, target: 0, diameter: 0.4 }],
    trays: [tray(0, 0, "PLA", "#1C1C1C", "PLA Basic", 90), tray(1, 0, "PETG", "#F5C400", "PETG HF", 20), tray(2, 0, null, null, null, null), tray(3, 0, "PLA", "#E8E8E8", "PLA Basic", null)],
  }),
} as unknown as PrinterView;

const head = (index: number, type: string | null, colour: string | null, nozzle: number) => ({
  index,
  temp: 26,
  target: 0,
  active: index === 0,
  filament: type ? { type, colour, name: "Generic" } : null,
  loaded: Boolean(type),
  nozzle,
});

const U1 = {
  name: "U1",
  link: "moonraker",
  nozzle: "0.4",
  look: { base: "snapmaker", extruders: 4, ams: false, spools: 4 },
  live: state({ toolheads: [head(0, "PLA", "#1C1C1C", 0.4), head(1, "PLA", "#E8E8E8", 0.4), head(2, "PETG", "#2B5FD9", 0.4), head(3, "PLA", "#D93B2B", 0.6)] }),
} as unknown as PrinterView;

type Sample = { key: string; label: string; printer: PrinterView; extruder: number | null; nozzle?: string | null; reach?: number[] | null };

const SAMPLES: Sample[] = [
  { key: "h2c", label: "H2C, right nozzle, left is 0.6 mm", printer: H2C, extruder: 0 },
  { key: "h2c-zone", label: "H2C, part in the left-only strip", printer: H2C_SAME, extruder: 1, reach: [1] },
  { key: "h2c-06", label: "H2C, plate for 0.6 mm", printer: H2C, extruder: 1, nozzle: "0.6" },
  { key: "u1", label: "U1, T4 is 0.6 mm", printer: U1, extruder: 0 },
  { key: "h2c-same", label: "H2C, right nozzle, both 0.4 mm", printer: H2C_SAME, extruder: 0 },
  { key: "p2s", label: "P2S", printer: P2S, extruder: null },
];

export function SendSamples() {
  const [open, setOpen] = useState<string | null>(null);
  const sample = SAMPLES.find((s) => s.key === open);
  return (
    <Card className="flex flex-wrap gap-3 p-6">
      {SAMPLES.map((s) => (
        <Button key={s.key} onClick={() => setOpen(s.key)}>
          Send: {s.label}
        </Button>
      ))}
      <SendOptionsDialog
        open={Boolean(sample)}
        onClose={() => setOpen(null)}
        title="Send to print"
        plate={{
          what: "Bracket batch",
          code: "P-KIT01",
          filament: "PLA",
          colourName: "Black",
          colourHex: "#1C1C1C",
          extruder: sample?.extruder ?? null,
          nozzle: sample?.nozzle ?? null,
          reach: sample?.reach ?? null,
          grams: 42.3,
          seconds: 5340,
        }}
        printer={sample?.printer}
        confirm={`Send to the ${sample?.printer.name ?? ""}`}
        busy={false}
        error={null}
        problem={null}
        onSend={() => setOpen(null)}
      />
    </Card>
  );
}
