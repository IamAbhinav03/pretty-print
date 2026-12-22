/**
 * The life of a plate:
 *
 *   slicing → ready → sending → printing → printed
 *
 * with two side exits: failed, and cancelled ("taken apart"). Jobs have no
 * stored status of their own any more: shared/progress.ts works it out from
 * where their copies are.
 *
 * No path aliases here: drizzle-kit loads this file without them.
 */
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

/** A plate in one of these may still be changed: its objects moved, added or removed. */
export const EDITABLE_PLATE_STATUSES = ["slicing", "ready", "failed"] as const satisfies readonly PlateStatus[];

/**
 * What a person's request is, as the admins decide. Everything else is worked out.
 *
 *   review → active (approved: in the queue) → done
 *
 * with side exits: sent_back, withdrawn, and rejected (every one of its files
 * was rejected; set by itself when the last one is).
 */
export const JOB_STATES = ["review", "active", "sent_back", "rejected", "done", "withdrawn"] as const;
export type JobState = (typeof JOB_STATES)[number];

/** What a job's state may be set to by hand. Approving is "active"; owners may only withdraw. */
export const SETTABLE_JOB_STATES = ["active", "sent_back", "done", "withdrawn"] as const satisfies readonly JobState[];
export type SettableJobState = (typeof SETTABLE_JOB_STATES)[number];

/** An owner may still take it out: it is waiting for an admin, or in the queue. */
export const WITHDRAWABLE_JOB_STATES = ["review", "active"] as const satisfies readonly JobState[];
