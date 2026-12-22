import type { PlateView } from "@shared/api";

/*
 * The one print button a plate card has, by where the plate is up to:
 *   send        ready: pick a spool and send it
 *   slice-send  not sliced (a draft, or its slicing failed): slice it, then it goes by itself
 *   retry       its print failed: make it ready again (then it is "send")
 *   again       printed: a new plate just like it ("Print again")
 * None while it slices, sends or prints, once taken apart, or for a demo
 * plate that cannot be sent (a printed one can still be printed again).
 */
export type PrintAction = "send" | "slice-send" | "retry" | "again";

export function printActionOf(plate: Pick<PlateView, "status" | "demo" | "hasFile" | "printError">): PrintAction | null {
  if (plate.status === "printed") return "again";
  if (plate.demo) return null;
  if (plate.status === "ready") return "send";
  if (plate.status === "draft") return "slice-send";
  if (plate.status === "failed") {
    // As the plate page tells them apart: with a file, or the printer's complaint, the print failed.
    if (plate.hasFile) return "retry";
    return plate.printError === null ? "slice-send" : null;
  }
  return null;
}

/** Whether the action goes to the printer straight away, so it needs one that answers. */
export const needsPrinter = (action: PrintAction) => action === "send" || action === "slice-send";
