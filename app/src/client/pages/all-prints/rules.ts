import type { JobView, PartView } from "@shared/api";
import { PLATE_COUNTS_AS, type Counts } from "@shared/progress";

/*
 * What an admin may do with a job or part, and the plain reason when not.
 * The server checks all of this again; these only keep the buttons honest.
 */

/** Copies already on plates (or printed): a quantity cannot drop below this. */
export const held = (c: Counts) => c.printed + c.printing + c.planned;

/** Copies sitting on plates that are not printed yet: these block rejecting the whole print. */
export const onPlates = (c: Counts) => c.printing + c.planned;

type Part = Pick<PartView, "counts"> & { rejected?: PartView["rejected"] };

/**
 * Any part of a print in the queue or done can go on a plate, never a
 * rejected file: its waiting copies, or with none waiting, an extra copy
 * (a reprint, which does not count towards the print).
 */
export const canPlate = (job: Pick<JobView, "state">, part: Pick<Part, "rejected">) => (job.state === "active" || job.state === "done") && !part.rejected;

/** A part with copies waiting for a plate: the everyday way onto one. */
export const hasWaiting = (job: Pick<JobView, "state">, part: Part) => job.state === "active" && !part.rejected && part.counts.waiting > 0;

/** What ticking a whole print picks: its parts with copies waiting, or every part when none has any (a reprint). */
export function platePicks<P extends Part>(job: Pick<JobView, "state"> & { parts: P[] }): P[] {
  const can = job.parts.filter((p) => canPlate(job, p));
  const waiting = can.filter((p) => hasWaiting(job, p));
  return waiting.length ? waiting : can;
}

/**
 * What ticking several prints at once picks (a run, or the whole page):
 * every waiting part among them. Only when none is waiting, each print's
 * parts (reprints). One print alone picks as platePicks does.
 */
export function bulkPicks<J extends Pick<JobView, "state"> & { parts: Part[] }>(jobs: readonly J[]): Array<[J, J["parts"][number]]> {
  const picks = jobs.flatMap((job) => platePicks(job).map((p): [J, J["parts"][number]] => [job, p]));
  if (jobs.length === 1) return picks;
  const waiting = picks.filter(([job, p]) => hasWaiting(job, p));
  return waiting.length ? waiting : picks;
}

/** Why this part cannot go on a plate, or null if it can. */
export function partLock(job: Pick<JobView, "state">, part: Pick<Part, "rejected">): string | null {
  if (job.state === "review") return "In review: approve it first";
  if (job.state === "rejected" || job.state === "sent_back") return "The print is rejected";
  if (job.state === "withdrawn") return "Cancelled";
  if (part.rejected) return "This file was rejected";
  return null;
}

/** Why no part of this job can go on a plate, or null if some can. */
export function jobLock(job: JobView): string | null {
  if (job.parts.some((p) => canPlate(job, p))) return null;
  return partLock(job, {}) ?? "Every file was rejected";
}

/** Why the whole print cannot be rejected right now, or null if it can. */
export function rejectPrintLock(job: Pick<JobView, "state" | "counts">): string | null {
  if (job.state === "rejected") return "Already rejected";
  if (job.state === "withdrawn") return "Cancelled";
  if (job.state === "done") return "Marked done";
  const n = onPlates(job.counts);
  if (n > 0) return `${n === 1 ? "A copy is" : `${n} copies are`} on a plate. Take ${n === 1 ? "it" : "them"} off first.`;
  return null;
}

/** Why this file cannot be rejected right now, or null if it can. */
export function rejectLock(job: Pick<JobView, "state">, part: Pick<PartView, "copies">): string | null {
  if (job.state === "done") return "The print is marked done";
  if (job.state === "withdrawn") return "The print is cancelled";
  // Only plates that hold a copy (planned, printing or printed) keep the file; failed and taken-apart ones do not, nor copies printed by hand.
  const n = part.copies.filter((c) => c.plate && PLATE_COUNTS_AS[c.plate.status]).length;
  if (n > 0) return `${n === 1 ? "A copy is" : `${n} copies are`} on a plate. Take ${n === 1 ? "it" : "them"} off first.`;
  return null;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Copies of a part that could be marked printed by hand (made outside the
 * portal): those already marked, plus those not on a plate yet.
 */
export const handRoom = (part: Pick<PartView, "printedByHand" | "counts">) => part.printedByHand + part.counts.waiting;

/** Why copies of this part cannot be marked printed by hand, or null if they can. */
export function handLock(job: Pick<JobView, "state">, part: Pick<Part, "rejected">): string | null {
  if (job.state === "review") return "In review: approve it first";
  if (job.state === "rejected" || job.state === "sent_back") return "The print is rejected";
  if (job.state === "withdrawn") return "The print is cancelled";
  if (job.state === "done") return "The print is marked done";
  if (part.rejected) return "This file was rejected";
  return null;
}
