import type { JobView, PartView } from "@shared/api";
import type { Checked } from "@client/ui/checkbox";
import type { MenuEntry } from "@client/ui/context-menu-logic";

import { canPlate, hasWaiting, jobLock, partLock, plural, rejectPrintLock } from "./rules";

/*
 * The right-click menus of the All prints table: a print's row and a part's
 * row. They only offer what the drawer and the tick boxes already do, by the
 * same rules (rules.ts).
 */

export const plateLink = (parts: Array<Pick<PartView, "code">>) => `/plates/new?parts=${parts.map((p) => p.code).join(",")}`;

export type JobMenuActions = {
  open: () => void;
  approve: () => void;
  reject: () => void;
  /** Tick (true) or untick (false) the print for a plate. */
  pick: (on: boolean) => void;
  /** Ask to mark a plate failed: the printer said it finished, but it did not. */
  failPlate?: (code: string) => void;
};

/** A print's row: open it, approve it, plate it (or print it again), tick it, copy its code, reject it. */
export function jobMenu(job: JobView, picked: Checked, act: JobMenuActions): MenuEntry[] {
  // Copies waiting go on a plate; with none waiting, one extra copy of each part (a reprint).
  const waiting = job.parts.filter((p) => hasWaiting(job, p));
  const again = job.parts.filter((p) => canPlate(job, p));
  const out = job.parts.filter((p) => p.rejected).length;
  const printedOn = [...new Set(job.parts.flatMap((p) => p.copies.filter((c) => c.state === "printed" && c.plate).map((c) => c.plate!.code)))];
  const failPlate = act.failPlate;
  return [
    { label: "Open", icon: "eye", onSelect: act.open },
    job.state === "review" && { label: out > 0 ? `Approve the other ${plural(job.parts.length - out, "file")}` : "Approve", icon: "check", onSelect: act.approve },
    waiting.length > 0
      ? { kind: "link", label: "Add to plate", icon: "plate", to: plateLink(waiting) }
      : again.length > 0 && { kind: "link", label: "Print again", icon: "plate", to: plateLink(again) },
    picked === true
      ? { label: "Unselect", icon: "minus", onSelect: () => act.pick(false) }
      : { label: "Select", icon: "check", onSelect: () => act.pick(true), disabled: jobLock(job) },
    { kind: "separator" },
    { kind: "copy", label: `Copy ${job.code}`, icon: "copy", text: job.code },
    ...(failPlate ? printedOn.map((code): MenuEntry => ({ label: `Mark ${code} failed…`, icon: "warning", danger: true, onSelect: () => failPlate(code) })) : []),
    { kind: "separator" },
    (job.state === "review" || job.state === "active") && { label: "Reject…", icon: "x", danger: true, onSelect: act.reject, disabled: rejectPrintLock(job) },
  ];
}

/** A part's row under an opened print: tick it, plate just this part, copy its code. */
export function partMenu(job: JobView, part: PartView, picked: boolean, pick: (on: boolean) => void): MenuEntry[] {
  const lock = partLock(job, part);
  return [
    picked ? { label: "Unselect", icon: "minus", onSelect: () => pick(false) } : { label: "Select", icon: "check", onSelect: () => pick(true), disabled: lock },
    canPlate(job, part) && { kind: "link", label: hasWaiting(job, part) ? "Add this part to a plate" : "Print this part again", icon: "plate", to: plateLink([part]) },
    { kind: "separator" },
    { kind: "copy", label: `Copy ${part.code}`, icon: "copy", text: part.code },
  ];
}
