import type { PrinterView } from "@shared/api";
import { mm, nozzleChoices, sizeDiffers } from "@shared/nozzles";
import type { PrinterState } from "@shared/printer-state";
import { temperaturesOf, type TempReading } from "@shared/printer-temps";

/** A temperature to show, with the nozzle's size when the printer reported it. */
export type Reading = Omit<TempReading, "key"> & { key: string; kind: TempReading["key"]; size: number | null };

/**
 * The temperatures to show. A toolchanger's nozzles are its toolheads, T1
 * to T4 (only H2 Bambus have a left and a right); `nozzles: false` leaves
 * the nozzles out, for where the toolhead cards already show them.
 */
export function readingsOf(live: PrinterState, model: string, { nozzles = true }: { nozzles?: boolean } = {}): Reading[] {
  const all = temperaturesOf(live, model);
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
        return [{ key: `t${h.index}`, kind: "nozzle", label: `T${h.index + 1}`, now: Math.round(now), target: target && target > 0 ? Math.round(target) : null, inUse: h.active, size: h.nozzle ?? reported?.diameter ?? null }];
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

/**
 * When the nozzle the printer reports is not the size it is set up (and
 * slices) for: the size it has, and the words. Names the nozzle when only
 * some differ. Null when they agree, or nothing was reported.
 */
export function nozzleMismatch(printer: Pick<PrinterView, "look" | "link" | "nozzle">, live: PrinterState | null | undefined): { diameter: number; message: string } | null {
  const choices = nozzleChoices(printer, live);
  const off = choices.filter((c) => sizeDiffers(c.diameter, printer.nozzle));
  if (off.length === 0) return null;
  const diameter = off[0]!.diameter!;
  const set = `set up for ${mm(printer.nozzle)}`;
  const reported = choices.filter((c) => c.diameter != null);
  if (off.length === reported.length && off.every((c) => c.diameter === diameter)) {
    const what = choices.length >= 2 ? (printer.link === "bambu" ? "Both nozzles are" : "Every toolhead is") : `The printer has a ${mm(diameter)} nozzle on`;
    return { diameter, message: choices.length >= 2 ? `${what} ${mm(diameter)}, but the printer is ${set}.` : `${what}, but it is ${set}.` };
  }
  const names = off.map((c) => (printer.link === "bambu" ? `the ${c.label.toLowerCase()}` : c.label));
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  const sizes = [...new Set(off.map((c) => c.diameter))];
  const has = sizes.length === 1 ? `${off.length === 1 ? "is" : "are"} ${mm(diameter)}` : `${off.length === 1 ? "is" : "are"} ${sizes.map((d) => mm(d!)).join(" and ")}`;
  const sentence = `${list} ${has}, but the printer is ${set}.`;
  return { diameter, message: sentence.charAt(0).toUpperCase() + sentence.slice(1) };
}
