/*
 * How statuses look. The words live with the data (shared/progress.ts on
 * the server side); this file only says which colour family each one wears.
 * Colour is never the only signal: every badge also says its word.
 */

export type JobStatus = "queued" | "partly_planned" | "planned" | "printing" | "partly_printed" | "done" | "sent_back" | "withdrawn";
export type PlateStatus = "slicing" | "ready" | "failed" | "sending" | "printing" | "printed" | "cancelled";

export type Tone = "wait" | "plan" | "run" | "done" | "back" | "off";

export const JOB_LABEL: Record<JobStatus, string> = {
  queued: "In queue",
  partly_planned: "Partly planned",
  planned: "On a plate",
  printing: "Printing",
  partly_printed: "Partly printed",
  done: "Done",
  sent_back: "Sent back",
  withdrawn: "Withdrawn",
};

export const JOB_TONE: Record<JobStatus, Tone> = {
  queued: "wait",
  partly_planned: "plan",
  planned: "plan",
  printing: "run",
  partly_printed: "run",
  done: "done",
  sent_back: "back",
  withdrawn: "off",
};

export const PLATE_LABEL: Record<PlateStatus, string> = {
  slicing: "Slicing",
  ready: "Ready",
  failed: "Failed",
  sending: "Sending",
  printing: "Printing",
  printed: "Printed",
  cancelled: "Taken apart",
};

export const PLATE_TONE: Record<PlateStatus, Tone> = {
  slicing: "plan",
  ready: "plan",
  failed: "back",
  sending: "run",
  printing: "run",
  printed: "done",
  cancelled: "off",
};

/** Tailwind classes per tone: wash background, deep text, base dot. */
export const TONE_CLASS: Record<Tone, { wash: string; text: string; dot: string; fill: string }> = {
  wait: { wash: "bg-wait-wash", text: "text-wait-deep", dot: "bg-wait", fill: "var(--color-wait)" },
  plan: { wash: "bg-plan-wash", text: "text-plan-deep", dot: "bg-plan", fill: "var(--color-plan)" },
  run: { wash: "bg-run-wash", text: "text-run-deep", dot: "bg-run", fill: "var(--color-run)" },
  done: { wash: "bg-done-wash", text: "text-done-deep", dot: "bg-done", fill: "var(--color-done)" },
  back: { wash: "bg-back-wash", text: "text-back-deep", dot: "bg-back", fill: "var(--color-back)" },
  off: { wash: "bg-[#efeef3]", text: "text-quiet", dot: "bg-faint", fill: "var(--color-faint)" },
};

/** Live statuses pulse their dot. */
export const LIVE = new Set<JobStatus | PlateStatus>(["printing", "sending", "slicing"]);
