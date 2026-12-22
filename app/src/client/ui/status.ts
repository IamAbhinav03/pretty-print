import type { IconName } from "./pixel/icons";

/*
 * How statuses look. The words live with the data (shared/progress.ts on
 * the server side); this file only says which marker each one wears and
 * which doodle it carries. Colour is never the only signal: every badge
 * also says its word.
 *
 *   In review: violet. In queue: sky. Printing: orange. Partly printed:
 *   yellow. Done: mint. Cancelled: grey. Rejected and failed: oops red.
 *
 * A print laid out on a plate is still just "In queue" to everyone: plates
 * show only on the plate pages.
 */

export type JobStatus = "in_review" | "queued" | "partly_planned" | "planned" | "printing" | "partly_printed" | "done" | "rejected" | "withdrawn";
export type PlateStatus = "draft" | "slicing" | "ready" | "failed" | "sending" | "printing" | "printed" | "cancelled";

export type Tone = "wait" | "plan" | "run" | "part" | "done" | "back" | "fail" | "off";

export const JOB_LABEL: Record<JobStatus, string> = {
  in_review: "In review",
  queued: "In queue",
  partly_planned: "In queue",
  planned: "In queue",
  printing: "Printing",
  partly_printed: "Partly printed",
  done: "Done",
  rejected: "Rejected",
  withdrawn: "Cancelled",
};

export const JOB_TONE: Record<JobStatus, Tone> = {
  in_review: "plan",
  queued: "wait",
  partly_planned: "wait",
  planned: "wait",
  printing: "run",
  partly_printed: "part",
  done: "done",
  rejected: "fail",
  withdrawn: "off",
};

export const PLATE_LABEL: Record<PlateStatus, string> = {
  draft: "Not sliced",
  slicing: "Slicing",
  ready: "Ready",
  failed: "Failed",
  sending: "Sending",
  printing: "Printing",
  printed: "Printed",
  cancelled: "Taken apart",
};

export const PLATE_TONE: Record<PlateStatus, Tone> = {
  draft: "wait",
  slicing: "plan",
  ready: "plan",
  failed: "fail",
  sending: "run",
  printing: "run",
  printed: "done",
  cancelled: "off",
};

/**
 * Tailwind classes per tone: wash background with deep text (for boxes on a
 * page), the marker itself (dots, bars), and the sticker: the marker as a
 * fill with text that reads on it.
 */
export const TONE_CLASS: Record<Tone, { wash: string; text: string; dot: string; fill: string; sticker: string }> = {
  wait: { wash: "bg-wait-wash", text: "text-wait-deep", dot: "bg-wait", fill: "var(--color-wait)", sticker: "bg-wait text-on-marker" },
  plan: { wash: "bg-plan-wash", text: "text-plan-deep", dot: "bg-plan", fill: "var(--color-plan)", sticker: "bg-plan text-on-marker" },
  run: { wash: "bg-run-wash", text: "text-run-deep", dot: "bg-run", fill: "var(--color-run)", sticker: "bg-run text-on-marker" },
  part: { wash: "bg-part-wash", text: "text-part-deep", dot: "bg-part", fill: "var(--color-part)", sticker: "bg-part text-on-marker" },
  done: { wash: "bg-done-wash", text: "text-done-deep", dot: "bg-done", fill: "var(--color-done)", sticker: "bg-done text-on-marker" },
  back: { wash: "bg-back-wash", text: "text-back-deep", dot: "bg-back", fill: "var(--color-back)", sticker: "bg-back text-on-marker" },
  fail: { wash: "bg-fail-wash", text: "text-fail-deep", dot: "bg-fail", fill: "var(--color-fail)", sticker: "bg-fail text-on-marker" },
  off: { wash: "bg-(--ui-tag)", text: "text-quiet", dot: "bg-faint", fill: "var(--color-faint)", sticker: "bg-rule-2 text-quiet" },
};

/** The doodle each tone carries on its sticker. */
export const TONE_ICON: Record<Tone, IconName> = {
  wait: "hourglass",
  plan: "plate",
  run: "nozzle",
  part: "layers",
  done: "check",
  back: "undo",
  fail: "x",
  off: "minus",
};

/** Doodles for statuses that say more than their tone. */
export const STATUS_ICON: Partial<Record<JobStatus | PlateStatus, IconName>> = {
  draft: "note",
  slicing: "layers",
  ready: "flag",
  sending: "send",
  printed: "check",
  cancelled: "x",
  withdrawn: "minus",
  in_review: "eye",
};

/** Live statuses pulse their dot. */
export const LIVE = new Set<JobStatus | PlateStatus>(["printing", "sending", "slicing"]);
