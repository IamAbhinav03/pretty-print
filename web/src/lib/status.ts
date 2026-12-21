/**
 * The life of a print job, in order, plus the two ways it can leave early.
 *
 *   in_review → approved → slicing → printing → printed
 *   in_review → rejected            (admin found a problem)
 *   slicing | printing → failed     (the slicer or the printer said no)
 *
 * Shared by the database layer and the UI, so the words and the order live
 * in one place.
 */
export const JOB_STATUSES = [
  "in_review",
  "approved",
  "slicing",
  "printing",
  "printed",
  "rejected",
  "failed",
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

export const STATUS_LABEL: Record<JobStatus, string> = {
  in_review: "In review",
  approved: "Approved",
  slicing: "Slicing",
  printing: "Printing",
  printed: "Printed",
  rejected: "Rejected",
  failed: "Failed",
};

/** One line on what each status means, for tooltips and empty states. */
export const STATUS_HINT: Record<JobStatus, string> = {
  in_review: "Waiting for an admin to look it over",
  approved: "Looks good — waiting for a plate",
  slicing: "Being sliced for the printer",
  printing: "On the bed right now",
  printed: "Done — come and get it",
  rejected: "Sent back with remarks",
  failed: "The slicer or printer stopped it",
};

export function isJobStatus(value: unknown): value is JobStatus {
  return typeof value === "string" && (JOB_STATUSES as readonly string[]).includes(value);
}
