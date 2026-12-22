import type { JobView, PartView } from "@shared/api";
import type { Checked } from "@client/ui/checkbox";
import type { MenuEntry } from "@client/ui/context-menu-logic";

import { canPlate, handLock, handRoom, hasWaiting, jobLock, partLock, plural, rejectLock, rejectPrintLock } from "./rules";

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
  /** Open the print at this part's "Printed by hand" count. */
  byHand?: (part: PartView) => void;
  /** Open the print at this part, asking why it cannot be printed. */
  rejectFile?: (part: PartView) => void;
};

/** Up to this many files are listed one by one under "Reject one file"; more open the print instead. */
const FILES_LISTED = 6;

/** Why no copy of this part can be marked printed by hand from a menu, or null if some can. */
export function handMenuLock(job: Pick<JobView, "state">, part: PartView): string | null {
  return handLock(job, part) ?? (handRoom(part) > 0 ? null : "Every copy is on a plate");
}

/** A file can be rejected on its own while the print is in review or in the queue. */
export const canRejectFile = (job: Pick<JobView, "state" | "status">, part: Pick<PartView, "rejected">) =>
  !part.rejected && (job.state === "review" || job.state === "active") && job.status !== "rejected";

/** A print's row: open it, approve it, plate it (or print it again), tick it, copy its code, reject it. */
export function jobMenu(job: JobView, picked: Checked, act: JobMenuActions): MenuEntry[] {
  // Copies waiting go on a plate; with none waiting, one extra copy of each part (a reprint).
  const waiting = job.parts.filter((p) => hasWaiting(job, p));
  const again = job.parts.filter((p) => canPlate(job, p));
  const out = job.parts.filter((p) => p.rejected).length;
  const printedOn = [...new Set(job.parts.flatMap((p) => p.copies.filter((c) => c.state === "printed" && c.plate).map((c) => c.plate!.code)))];
  const failPlate = act.failPlate;
  const byHand = act.byHand;
  // The part to open at: one with copies still waiting, else one already marked by hand.
  const handPart = job.parts.find((p) => !handMenuLock(job, p) && p.counts.waiting > 0) ?? job.parts.find((p) => !handMenuLock(job, p));
  return [
    { label: "Open", icon: "eye", onSelect: act.open },
    job.state === "review" && { label: out > 0 ? `Approve the other ${plural(job.parts.length - out, "file")}` : "Approve", icon: "check", onSelect: act.approve },
    waiting.length > 0
      ? { kind: "link", label: "Add to plate", icon: "plate", to: plateLink(waiting) }
      : again.length > 0 && { kind: "link", label: "Print again", icon: "plate", to: plateLink(again) },
    byHand && handPart && { label: "Printed by hand…", icon: "pencil", onSelect: () => byHand(handPart) },
    picked === true
      ? { label: "Unselect", icon: "minus", onSelect: () => act.pick(false) }
      : { label: "Select", icon: "check", onSelect: () => act.pick(true), disabled: jobLock(job) },
    { kind: "separator" },
    { kind: "copy", label: `Copy ${job.code}`, icon: "copy", text: job.code },
    ...(failPlate ? printedOn.map((code): MenuEntry => ({ label: `Mark ${code} failed…`, icon: "warning", danger: true, onSelect: () => failPlate(code) })) : []),
    { kind: "separator" },
    ...rejectFileEntries(job, act.rejectFile),
    (job.state === "review" || job.state === "active") && { label: "Reject…", icon: "x", danger: true, onSelect: act.reject, disabled: rejectPrintLock(job) },
  ];
}

/** With several files, each can be left out on its own: listed by name, or with many, one entry that opens the print. */
function rejectFileEntries(job: JobView, rejectFile: JobMenuActions["rejectFile"]): MenuEntry[] {
  if (!rejectFile || job.parts.length < 2) return [];
  const files = job.parts.filter((p) => canRejectFile(job, p));
  if (files.length < 2) return [];
  if (files.length > FILES_LISTED) {
    const first = files.find((p) => !rejectLock(job, p)) ?? files[0]!;
    return [{ label: "Reject one file…", icon: "x", danger: true, onSelect: () => rejectFile(first) }];
  }
  return [
    { kind: "label", label: "Reject one file" },
    ...files.map((p): MenuEntry => ({ label: `${p.modelName}…`, icon: "x", danger: true, onSelect: () => rejectFile(p), disabled: rejectLock(job, p) })),
    { kind: "separator" },
  ];
}

export type PartMenuActions = {
  /** Open the print at this part's "Printed by hand" count. */
  byHand?: () => void;
  /** Open the print at this part, asking why it cannot be printed. */
  reject?: () => void;
};

/** A part's row under an opened print: tick it, plate just this part, count copies printed by hand, copy its code, reject just this file. */
export function partMenu(job: JobView, part: PartView, picked: boolean, pick: (on: boolean) => void, act: PartMenuActions = {}): MenuEntry[] {
  const lock = partLock(job, part);
  return [
    picked ? { label: "Unselect", icon: "minus", onSelect: () => pick(false) } : { label: "Select", icon: "check", onSelect: () => pick(true), disabled: lock },
    canPlate(job, part) && { kind: "link", label: hasWaiting(job, part) ? "Add this part to a plate" : "Print this part again", icon: "plate", to: plateLink([part]) },
    act.byHand && !part.rejected && { label: "Printed by hand…", icon: "pencil", onSelect: act.byHand, disabled: handMenuLock(job, part) },
    { kind: "separator" },
    { kind: "copy", label: `Copy ${part.code}`, icon: "copy", text: part.code },
    act.reject && canRejectFile(job, part) && { kind: "separator" },
    act.reject && canRejectFile(job, part) && { label: "Reject file…", icon: "x", danger: true, onSelect: act.reject, disabled: rejectLock(job, part) },
  ];
}
