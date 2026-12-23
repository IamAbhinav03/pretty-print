import type { PrintOptions, PrinterView } from "@shared/api";

import { tagOf } from "../printers/status";

/**
 * Whether a printer can be picked for a plate, and its status in a word.
 * Under maintenance or not set up: greyed out. A printer kept unconnected on
 * purpose (slice, then download the G-code) stays pickable.
 */
export function pickable(option: Pick<PrintOptions[number], "maintenance" | "canSend">, view: PrinterView | undefined): { ok: boolean; words: string } {
  if (option.maintenance) return { ok: false, words: "Under maintenance" };
  if (view?.link === "none") return { ok: true, words: "Not connected: download the G-code" };
  if (!option.canSend) return { ok: false, words: "Not set up" };
  return { ok: true, words: view ? tagOf(view).words : "Ready" };
}
