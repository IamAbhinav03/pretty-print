import { TEMP_EVERY_MS, TEMP_KEEP_MS, sampleOf, type TempSample } from "@shared/printer-temps";

import { printerStates } from "./monitor";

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

export const tempHistoryOf = (printerId: string): TempSample[] => history.get(printerId) ?? [];
