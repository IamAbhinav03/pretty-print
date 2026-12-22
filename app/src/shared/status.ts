/**
 * The life of a print job:
 *
 *   in_review → slicing → approved → printing → printed
 *
 * and two side exits, rejected and failed. The database keeps these names;
 * people see the words in STATUS_LABEL.
 *
 * Shared by the database layer and the UI, so the words and the order live in
 * one place. No path aliases here: drizzle-kit loads this file without them.
 */
export const JOB_STATUSES = ["in_review", "slicing", "approved", "printing", "printed", "rejected", "failed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const STATUS_LABEL: Record<JobStatus, string> = {
  in_review: "In queue",
  slicing: "Slicing",
  approved: "Ready",
  printing: "Printing",
  printed: "Done",
  rejected: "Sent back",
  failed: "Failed",
};

/** One line on what each status means for the person waiting. */
export const STATUS_HINT: Record<JobStatus, string> = {
  in_review: "Waiting for its turn",
  slicing: "Getting ready for the printer",
  approved: "Waiting for a free printer",
  printing: "On the printer right now",
  printed: "Come and pick it up",
  rejected: "Needs a fix before it can print",
  failed: "Something went wrong with the print",
};

/** What an admin can set by hand. "Slicing" belongs to the slicer. */
export const SETTABLE_JOB_STATUSES = ["in_review", "approved", "printing", "printed", "failed", "rejected"] as const satisfies readonly JobStatus[];
export type SettableJobStatus = (typeof SETTABLE_JOB_STATUSES)[number];

/** Still needs something from someone: what the queue shows by default. */
export const OPEN_JOB_STATUSES = ["in_review", "slicing", "approved", "printing", "failed"] as const satisfies readonly JobStatus[];

export const PLATE_STATUSES = ["slicing", "ready", "failed", "sending", "printing", "printed", "cancelled"] as const;
export type PlateStatus = (typeof PLATE_STATUSES)[number];

export const PLATE_STATUS_LABEL: Record<PlateStatus, string> = {
  slicing: "Slicing",
  ready: "Ready",
  failed: "Failed",
  sending: "Sending",
  printing: "Printing",
  printed: "Done",
  cancelled: "Taken apart",
};

/** What an admin can set by hand on a plate. "Cancelled" is the Take apart action. */
export const SETTABLE_PLATE_STATUSES = ["ready", "printing", "printed", "failed", "cancelled"] as const satisfies readonly PlateStatus[];
export type SettablePlateStatus = (typeof SETTABLE_PLATE_STATUSES)[number];

type Carry = { from: JobStatus[]; to: JobStatus } | null;

/**
 * An admin changes a plate by hand: which of its jobs follow, and to what.
 * Jobs an admin put back in the queue or sent back stay where they are.
 */
export const PLATE_CARRIES: Record<SettablePlateStatus, Carry> = {
  ready: { from: ["slicing", "printing", "printed", "failed"], to: "approved" },
  printing: { from: ["slicing", "approved", "printed", "failed"], to: "printing" },
  printed: { from: ["slicing", "approved", "printing", "failed"], to: "printed" },
  failed: { from: ["slicing", "approved", "printing", "printed"], to: "failed" },
  cancelled: { from: ["slicing", "approved", "printing", "failed"], to: "in_review" },
};

/**
 * The slicer or a printer moves a plate by itself: only jobs exactly where
 * that step expects them follow, so a status set by hand is never overwritten.
 */
export const AUTO_CARRIES = {
  sliced: { from: ["slicing"], to: "approved" },
  sliceFailed: { from: ["slicing"], to: "in_review" },
  started: { from: ["approved"], to: "printing" },
  finished: { from: ["approved", "printing"], to: "printed" },
  stopped: { from: ["approved", "printing"], to: "failed" },
} as const satisfies Record<string, { from: readonly JobStatus[]; to: JobStatus }>;
