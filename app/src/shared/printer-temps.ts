import type { PrinterState } from "./printer-state";

/** One temperature to show: "Left nozzle 218 / 220 °C". */
export type TempReading = {
  key: "left" | "right" | "nozzle" | "bed" | "chamber";
  label: string;
  /** °C, rounded. */
  now: number;
  /** °C it is heating to, rounded; null when its heater is off or it has not said. */
  target: number | null;
  /** The nozzle in use, on a two-nozzle printer. */
  inUse?: boolean;
};

/** P1 and A1 printers send a chamber number without a sensor behind it. */
export const measuresChamber = (model: string) => !/^\s*(P1|A1)/i.test(model);

const round = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? null : Math.round(n));
const targetOf = (n: number | null | undefined) => {
  const t = round(n);
  return t && t > 0 ? t : null;
};

/**
 * What to show, in order: the nozzles (left then right on a two-nozzle
 * printer), the bed, then the chamber if the printer measures it. Readings
 * it has not sent are left out.
 */
export function temperaturesOf(live: PrinterState, model: string): TempReading[] {
  const out: TempReading[] = [];
  const nozzles = live.nozzles ?? [];
  if (nozzles.length >= 2) {
    for (const id of [1, 0]) {
      const n = nozzles.find((x) => x.id === id);
      const now = round(n?.temp);
      if (n && now !== null) {
        out.push({ key: id === 1 ? "left" : "right", label: id === 1 ? "Left nozzle" : "Right nozzle", now, target: targetOf(n.target), inUse: live.activeNozzle === id });
      }
    }
  } else {
    const now = round(live.nozzleTemp);
    if (now !== null) out.push({ key: "nozzle", label: "Nozzle", now, target: targetOf(live.nozzleTarget) });
  }
  const bed = round(live.bedTemp);
  if (bed !== null) out.push({ key: "bed", label: "Bed", now: bed, target: targetOf(live.bedTarget) });
  const chamber = round(live.chamberTemp);
  if (chamber !== null && measuresChamber(model)) out.push({ key: "chamber", label: "Chamber", now: chamber, target: targetOf(live.chamberTarget) });
  return out;
}

/** "218 / 220 °C", or "25 °C" with the heater off. */
export const tempWords = (r: Pick<TempReading, "now" | "target">) => (r.target !== null ? `${r.now} / ${r.target} °C` : `${r.now} °C`);
