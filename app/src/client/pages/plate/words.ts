import type { PrinterView } from "@shared/api";
import type { AmsTray } from "@shared/printer-state";

/** "0.20mm Standard @BBL P2S" → "0.20 mm Standard" */
export const tidyPreset = (preset: string) => preset.replace(/\s*@.*$/, "").replace(/(\d)mm\b/, "$1 mm");

export const objects = (n: number) => (n === 1 ? "1 object" : `${n} objects`);

/** 95 → "1 h 35 min left" */
export function minutesLeft(minutes: number | null | undefined) {
  if (minutes == null) return null;
  if (minutes < 1) return "Almost done";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${[h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ")} left`;
}

/**
 * Which copies of a part sit on this plate, as people count them: "copy 2",
 * "copies 2, 3 of 5", "copies 1–4", "all 3 copies".
 */
export function copyWords(numbers: number[], quantity: number) {
  const n = [...numbers].sort((a, b) => a - b);
  if (n.length === 0) return "";
  if (n.length === quantity && quantity > 1) return quantity === 2 ? "both copies" : `all ${quantity} copies`;
  if (n.length === 1) return quantity > 1 ? `copy ${n[0]} of ${quantity}` : "1 copy";
  // Runs of three or more read better as a range.
  const runs: string[] = [];
  for (let i = 0; i < n.length; ) {
    let j = i;
    while (j + 1 < n.length && n[j + 1] === n[j]! + 1) j += 1;
    runs.push(j - i >= 2 ? `${n[i]}–${n[j]}` : n.slice(i, j + 1).join(", "));
    i = j + 1;
  }
  return `copies ${runs.join(", ")}${quantity > n.length ? ` of ${quantity}` : ""}`;
}

/** What the slicer said, in words a person can act on. */
export function plainSliceError(error: string | null, detail: string | null) {
  const said = `${error ?? ""} ${detail ?? ""}`.toLowerCase();
  if (/not reachable|econnrefused|fetch failed/.test(said)) return "The slicer is not answering. Wait a minute, then try again.";
  if (/timed? ?out|sigkill|sigterm/.test(said)) return "The slicer took too long and gave up. Try again, or put fewer things on the plate.";
  if (/floating|no contact|build plate/.test(said)) return "Something is floating above the bed. Edit the plate and lay that object flat.";
  if (/outside|out of|beyond|boundary|not fit|too (large|big|tall)|exceed/.test(said)) return "Something does not fit on the bed. Edit the plate and move it, or take it off.";
  if (/wipe tower|prime tower|g-code conflicts/.test(said)) return "The slicer found toolpaths that clash, usually the prime tower against an object or two objects' brims. Edit the plate and leave more room, or auto-arrange with more space between objects.";
  if (/overlap|collision|conflict|too close/.test(said)) return "Two things on the plate touch each other. Edit the plate and move them apart.";
  if (/not found|no such file/.test(said)) return "A model file has gone missing. Ask for it to be sent in again.";
  if (/empty|no (layers|object)|nothing to slice/.test(said)) return "The slicer found nothing to print. The model may be broken or far too thin.";
  return "The slicer could not make this plate. Trying again sometimes helps. If not, edit the plate and check the models.";
}

/** Free to start a print: what sending needs. */
export const isFree = (live: PrinterView["live"]) => live?.connection === "online" && ["IDLE", "FINISH", "FAILED"].includes(live.gcodeState ?? "IDLE");

/** What stands between this printer and a print, or null when nothing does. */
export function printerProblem(printer: PrinterView | undefined, name: string): string | null {
  if (!printer) return null;
  if (printer.maintenance.on) return `${name} is under maintenance.`;
  if (!printer.configured) return `${name} is not set up. Add its details on its printer page, or download the file and print it from a USB stick.`;
  const live = printer.live;
  if (!live || live.connection === "connecting") return `Still connecting to the ${name}.`;
  if (live.connection !== "online") return `The ${name} is not answering. Is it switched on?`;
  if (live.commandsAllowed === false) return `The ${name} can be watched but not told to print, because Developer Mode is off. On the printer, open Settings, then Network, and turn on LAN Only Mode and Developer Mode.`;
  if (!isFree(live)) return `The ${name} is busy with another print. Wait for it to finish.`;
  return null;
}

/**
 * What stops a plate going to this printer at all, or null: not set up, not
 * answering, or not taking commands. A busy printer is not on the list: it
 * may be free by the time a plate is sliced, so that stays a heads-up.
 */
export function cannotSend(printer: PrinterView | undefined, name: string): string | null {
  if (!printer) return null;
  const live = printer.live;
  if (printer.configured && live?.connection === "online" && live.commandsAllowed !== false) return null;
  return printerProblem(printer, name);
}

/** "A1", "HT1", or which outside spool. */
export function slotName(tray: AmsTray, trays: AmsTray[]) {
  if (tray.unit < 0) {
    if (trays.filter((t) => t.unit < 0).length < 2) return "outside spool";
    return tray.index === 254 ? "left outside spool" : "right outside spool";
  }
  if (tray.unit >= 128) return `slot HT${tray.unit - 127}`;
  return `slot ${String.fromCharCode(65 + tray.unit)}${tray.slot + 1}`;
}

/** "a", "a and b", "a, b and c" */
export function listWords(items: readonly string[]) {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/**
 * What "Print again" made, for the toast: a copy of the printed plate,
 * ready at once, or sliced first (it had no file, or parts were left out).
 */
export function againWords(from: string, made: string, left: ReadonlyArray<{ partCode: string; why: string }>, resliced: boolean) {
  const start = `${made} is a copy of ${from}`;
  if (!resliced) return `${start}, ready to print.`;
  if (left.length === 0) return `${start}. It is being sliced, then you can send it.`;
  return `${start}, without ${listWords(left.map((l) => `${l.partCode} (${l.why})`))}. It is being sliced, then you can send it.`;
}
