import { TEMP_EVERY_MS, TEMP_KEEP_MS, sampleOf, type TempSample } from "@shared/printer-temps";

import { getLink, printerStates } from "./monitor";

/** The last half hour of each printer's temperatures, in memory: it starts empty after a restart. */
const history = new Map<string, TempSample[]>();

/** Note every online printer's temperatures every two seconds, so the graph has an even beat. */
export function startTempHistory() {
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [id, state] of Object.entries(printerStates())) {
      const list = history.get(id) ?? [];
      const sample = state.connection === "online" ? sampleOf(state, now) : null;
      if (sample) list.push(sample);
      while (list.length > 0 && list[0]!.t < now - TEMP_KEEP_MS) list.shift();
      if (list.length > 0) history.set(id, list);
      else history.delete(id);
    }
  }, TEMP_EVERY_MS);
  timer.unref();
}

/**
 * What the graph starts from: the printer's own record where it keeps one
 * (Klipper's 20 minutes survive our restarts), with ours before and after it.
 */
export async function tempHistoryOf(printerId: string): Promise<TempSample[]> {
  const ours = history.get(printerId) ?? [];
  const link = getLink(printerId);
  if (!link || link.kind === "bambu" || !link.tempHistory || link.state.connection !== "online") return ours;
  try {
    const theirs = await link.tempHistory();
    if (theirs.length === 0) return ours;
    const from = theirs[0]!.t;
    const to = theirs.at(-1)!.t;
    return [...ours.filter((s) => s.t < from), ...theirs, ...ours.filter((s) => s.t > to)];
  } catch {
    return ours;
  }
}
