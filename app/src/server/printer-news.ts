import type { PrinterState } from "@shared/printer-state";

/**
 * A printer reports about once a second, and each report used to make every
 * open page fetch the printers list again. News of a printer is now passed on
 * at most once per `every` ms, except for a real change (it connects or drops,
 * starts, pauses or ends a print, or raises an error), which goes at once.
 * Readings that only drift (temperatures, progress) wait for the next beat.
 */
export function createPrinterNews(tell: () => void, every = 2500, now: () => number = Date.now) {
  const last = new Map<string, string>();
  let lastTold = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const send = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    lastTold = now();
    tell();
  };

  return (printerId: string, state: PrinterState) => {
    const key = [state.connection, state.error, state.gcodeState, state.printError, state.subtask, state.trays.length, (state.alerts ?? []).map((a) => a.code).join(",")].join("|");
    const changed = last.get(printerId) !== key;
    last.set(printerId, key);
    if (changed) return send();
    const wait = lastTold + every - now();
    if (wait <= 0) return send();
    // One trailing message, so the last readings of a burst still arrive.
    if (!timer) {
      timer = setTimeout(send, wait);
      timer.unref?.();
    }
  };
}
