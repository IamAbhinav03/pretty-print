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

const whole = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? null : Math.round(n));
/** For the graph: a tenth of a degree, so slow changes draw a curve rather than steps. */
const tenth = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? null : Math.round(n * 10) / 10);

/**
 * What to show, in order: the nozzles (left then right on a two-nozzle
 * printer), the bed, then the chamber if the printer measures it. Readings
 * it has not sent are left out.
 */
export function temperaturesOf(live: PrinterState, model: string, exact = false): TempReading[] {
  const round = exact ? tenth : whole;
  const targetOf = (n: number | null | undefined) => {
    const t = round(n);
    return t && t > 0 ? t : null;
  };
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

/** A temperature to show, with the nozzle's size when the printer reported it. */
export type Reading = Omit<TempReading, "key"> & { key: string; kind: TempReading["key"]; size: number | null };

/**
 * The temperatures to show. A toolchanger's nozzles are its toolheads, T1
 * to T4 (only H2 Bambus have a left and a right); `nozzles: false` leaves
 * the nozzles out, for where the toolhead cards already show them.
 */
export function readingsOf(live: PrinterState, model: string, { nozzles = true, exact = false }: { nozzles?: boolean; exact?: boolean } = {}): Reading[] {
  const all = temperaturesOf(live, model, exact);
  const round = exact ? tenth : whole;
  const heads = live.toolheads ?? [];
  const rest = all.filter((r) => r.key === "bed" || r.key === "chamber").map((r): Reading => ({ ...r, kind: r.key, size: null }));
  if (!nozzles) return rest;
  if (heads.length > 0) {
    const tools = [...heads]
      .sort((a, b) => a.index - b.index)
      .flatMap((h): Reading[] => {
        const reported = live.nozzles?.find((n) => n.id === h.index);
        const now = h.temp ?? reported?.temp ?? null;
        if (now == null || !Number.isFinite(now)) return [];
        const target = h.target ?? reported?.target ?? null;
        return [{ key: `t${h.index}`, kind: "nozzle", label: `T${h.index + 1}`, now: round(now)!, target: target && target > 0 ? round(target) : null, inUse: h.active, size: h.nozzle ?? reported?.diameter ?? null }];
      });
    return [...tools, ...rest];
  }
  const nozzleList = live.nozzles ?? [];
  const sized = all
    .filter((r) => r.key === "left" || r.key === "right" || r.key === "nozzle")
    .map((r): Reading => {
      const id = r.key === "left" ? 1 : 0;
      const n = r.key === "nozzle" ? nozzleList[0] : nozzleList.find((x) => x.id === id);
      return { ...r, kind: r.key, size: n?.diameter ?? null };
    });
  return [...sized, ...rest];
}

/** One moment of a printer's temperatures: when (ms), and each reading's key → [now, target or null]. */
export type TempSample = { t: number; r: Record<string, [number, number | null]> };

/** How often the server notes the temperatures, and how far back it keeps them. */
export const TEMP_EVERY_MS = 2_000;
export const TEMP_KEEP_MS = 30 * 60_000;

/** A sample from a live state: every reading the printer sent, chamber included (the screen leaves out what it should not show). */
export function sampleOf(live: PrinterState, t: number): TempSample | null {
  const readings = readingsOf(live, "", { exact: true });
  if (readings.length === 0) return null;
  return { t, r: Object.fromEntries(readings.map((x) => [x.key, [x.now, x.target]])) };
}
