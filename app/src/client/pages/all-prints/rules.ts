import type { JobView, PartView } from "@shared/api";
import type { Counts } from "@shared/progress";

/*
 * What an admin may do with a job or part, and the plain reason when not.
 * The server checks all of this again; these only keep the buttons honest.
 */

/** Copies already on plates (or printed): a quantity cannot drop below this. */
export const held = (c: Counts) => c.printed + c.printing + c.planned;

/** Copies sitting on plates that are not printed yet: these block sending back. */
export const onPlates = (c: Counts) => c.printing + c.planned;

/** Only waiting copies of active jobs can go on a plate. */
export const canPlate = (job: Pick<JobView, "state">, part: Pick<PartView, "counts">) => job.state === "active" && part.counts.waiting > 0;

/** Why this part cannot go on a plate, or null if it can. */
export function partLock(job: Pick<JobView, "state">, part: Pick<PartView, "counts">): string | null {
  if (job.state === "sent_back") return "Sent back: it waits for the owner";
  if (job.state === "withdrawn") return "Withdrawn by its owner";
  if (job.state === "done") return "Marked done";
  if (part.counts.waiting > 0) return null;
  if (part.counts.printed >= part.counts.total) return "Every copy is printed";
  return "Nothing waiting: every copy is on a plate";
}

/** Why no part of this job can go on a plate, or null if some can. */
export function jobLock(job: JobView): string | null {
  if (job.parts.some((p) => canPlate(job, p))) return null;
  return partLock(job, { counts: job.counts });
}

/** Why it cannot be sent back right now, or null if it can. */
export function sendBackLock(job: Pick<JobView, "state" | "counts">): string | null {
  if (job.state === "sent_back") return "Already sent back";
  const n = onPlates(job.counts);
  if (n > 0) return `${n === 1 ? "A copy is" : `${n} copies are`} on a plate. Take ${n === 1 ? "it" : "them"} off first.`;
  return null;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
