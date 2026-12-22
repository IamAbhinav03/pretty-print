import type { PlateView } from "@shared/api";
import { filamentById } from "@shared/filaments";
import type { PlateStatus } from "@shared/status";

/*
 * Finding plates on the Plates page: a status tab, a search, and menus for
 * material, colour and printer. All of it works on the plates already
 * loaded. Pure, so the tests can pin it.
 */

export type Show = "active" | "printed" | "failed" | "all";
export const SHOWS: Show[] = ["active", "printed", "failed", "all"];

/** On the go, most urgent first. */
export const ACTIVE: PlateStatus[] = ["printing", "sending", "ready", "slicing", "draft"];

export const inShow = (show: Show, status: PlateStatus) => (show === "all" ? true : show === "active" ? ACTIVE.includes(status) : status === show);

/** How the summary says each status on the go. */
const SAID: Partial<Record<PlateStatus, string>> = { draft: "not sliced" };

/** "2 printing, 13 ready, 1 slicing, 3 not sliced. 2 failed." */
export function summary(plates: readonly PlateView[]) {
  const count = (s: PlateStatus) => plates.filter((p) => p.status === s).length;
  const going = ACTIVE.map((s) => [s, count(s)] as const)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${n} ${SAID[s] ?? s}`);
  const failed = count("failed");
  const first = going.length ? `${going.join(", ")}.` : "Nothing on the go right now.";
  return failed ? `${first} ${failed} failed.` : first;
}

export type PlateFilters = { q: string; material: string | null; colour: string | null; printer: string | null };

export const isFiltered = (f: PlateFilters) => Boolean(f.q.trim() || f.material || f.colour || f.printer);

/** Codes as people type them: O for 0 and I or L for 1 after the prefix. */
function asCode(value: string) {
  const upper = value.trim().toUpperCase();
  const dash = upper.indexOf("-");
  return dash < 0 ? upper : upper.slice(0, dash + 1) + upper.slice(dash + 1).replace(/O/g, "0").replace(/[IL]/g, "1");
}

/** A plate that fits the menus and the search: its name or code, or a part code, print title or owner on it. */
export function plateMatches(plate: PlateView, f: PlateFilters): boolean {
  if (f.material && plate.filament !== f.material) return false;
  if (f.colour && plate.colourName.toLowerCase() !== f.colour.toLowerCase()) return false;
  if (f.printer && plate.printer.code !== f.printer) return false;
  const words = f.q.trim().toLowerCase();
  if (!words) return true;
  const code = asCode(f.q);
  if (plate.code.includes(code) || plate.items.some((i) => i.partCode.includes(code))) return true;
  return [plate.name, ...plate.items.flatMap((i) => [i.jobTitle, i.owner.name])].some((t) => t.toLowerCase().includes(words));
}

export type Choice = { value: string; label: string; hex?: string };

const byLabel = (a: Choice, b: Choice) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" });

/**
 * What the menus offer, from the plates themselves: colours only in the
 * chosen material, if one is. Whatever is chosen stays in its menu, even
 * when no plate has it any more, so the menu can still say it.
 */
export function choicesFrom(plates: readonly PlateView[], chosen: Omit<PlateFilters, "q">): { materials: Choice[]; colours: Choice[]; printers: Choice[] } {
  const materials = new Map<string, Choice>();
  const colours = new Map<string, Choice>();
  const printers = new Map<string, Choice>();
  for (const p of plates) {
    materials.set(p.filament, { value: p.filament, label: filamentById(p.filament)?.label ?? p.filament });
    if (!chosen.material || p.filament === chosen.material) colours.set(p.colourName.toLowerCase(), { value: p.colourName, label: p.colourName, hex: p.colourHex });
    printers.set(p.printer.code, { value: p.printer.code, label: p.printer.name });
  }
  if (chosen.material && !materials.has(chosen.material)) materials.set(chosen.material, { value: chosen.material, label: filamentById(chosen.material)?.label ?? chosen.material });
  if (chosen.colour && !colours.has(chosen.colour.toLowerCase())) colours.set(chosen.colour.toLowerCase(), { value: chosen.colour, label: chosen.colour });
  if (chosen.printer && !printers.has(chosen.printer)) printers.set(chosen.printer, { value: chosen.printer, label: chosen.printer });
  return { materials: [...materials.values()].sort(byLabel), colours: [...colours.values()].sort(byLabel), printers: [...printers.values()].sort(byLabel) };
}
