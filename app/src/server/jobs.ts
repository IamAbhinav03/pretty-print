import { and, asc, desc, eq, inArray, notInArray } from "drizzle-orm";

import { db } from "@server/db";
import { jobs, plateJobs, plates, users, type Job, type User } from "@server/db/schema";
import { announce } from "@server/events";
import { estimate } from "@server/slicer";
import type { JobView } from "@shared/api";
import { filamentById } from "@shared/filaments";

export const jobRef = (id: number) => `PP-${100 + id}`;
export const plateRef = (id: number) => `PL-${id}`;

/** Rows to what the screens show: owner, place in line, and which plates it is on. */
async function toViews(rows: Job[]): Promise<JobView[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [owners, waiting, onPlates] = await Promise.all([
    db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, [...new Set(rows.map((r) => r.userId))])),
    db.select({ id: jobs.id }).from(jobs).where(eq(jobs.status, "in_review")).orderBy(asc(jobs.createdAt), asc(jobs.id)),
    db
      .select({ jobId: plateJobs.jobId, copies: plateJobs.copies, id: plates.id, status: plates.status })
      .from(plateJobs)
      .innerJoin(plates, eq(plates.id, plateJobs.plateId))
      .where(and(inArray(plateJobs.jobId, ids), notInArray(plates.status, ["cancelled"])))
      .orderBy(asc(plates.id)),
  ]);
  const ownerOf = new Map(owners.map((o) => [o.id, o]));
  const placeOf = new Map(waiting.map((w, i) => [w.id, i + 1]));
  return rows.map((job) => {
    const mine = onPlates.filter((p) => p.jobId === job.id);
    return {
      id: job.id,
      ref: jobRef(job.id),
      title: job.title,
      quantity: job.quantity,
      note: job.purpose,
      filament: filamentById(job.materialPref)?.id ?? null,
      colourName: job.colourName,
      colourHex: job.colourHex,
      status: job.status,
      modelName: job.modelName,
      modelFormat: job.modelFormat,
      modelBytes: job.modelBytes,
      size: job.size,
      grams: job.estimateGrams,
      weighing: job.estimateState === "pending",
      remarks: job.remarks,
      owner: ownerOf.get(job.userId) ?? { id: job.userId, name: "Unknown" },
      pictureUrl: job.thumbPath ? `/api/jobs/${job.id}/picture?v=${versionOf(job.thumbPath)}` : null,
      place: placeOf.get(job.id) ?? null,
      plated: mine.filter((p) => p.status !== "failed").reduce((n, p) => n + p.copies, 0),
      plates: mine.map((p) => ({ id: p.id, ref: plateRef(p.id), status: p.status })),
      createdAt: job.createdAt.toISOString(),
    };
  });
}

/** Changes whenever the picture does, so browsers can cache it for good. */
export const versionOf = (picturePath: string) => picturePath.replace(/^.*-|\.png$/g, "");

/** A member's own jobs, newest first; every job, oldest first, for the admin. */
export async function listJobs(who: User): Promise<JobView[]> {
  const rows =
    who.role === "admin"
      ? await db.select().from(jobs).orderBy(asc(jobs.createdAt), asc(jobs.id))
      : await db.select().from(jobs).where(eq(jobs.userId, who.id)).orderBy(desc(jobs.createdAt), desc(jobs.id));
  return toViews(rows);
}

/** One job row, if this person may see it: their own, or any for the admin. */
export async function findJob(id: number, who: User): Promise<Job | null> {
  const where = who.role === "admin" ? eq(jobs.id, id) : and(eq(jobs.id, id), eq(jobs.userId, who.id));
  const [row] = await db.select().from(jobs).where(where).limit(1);
  return row ?? null;
}

export async function viewJob(job: Job): Promise<JobView> {
  return (await toViews([job]))[0]!;
}

/**
 * Slice a job's model once with the default settings, for its weight. Runs
 * behind the scenes: sending a print in never waits for it.
 */
export async function weighJob(jobId: number) {
  const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
  if (!job) return;
  try {
    const result = await estimate(job.modelPath, { filament: filamentById(job.materialPref)?.weighWith });
    await db
      .update(jobs)
      .set({
        estimateState: "done",
        estimateGrams: result.grams,
        estimateSeconds: result.seconds != null ? Math.round(result.seconds) : null,
        estimateError: null,
        size: result.objects[0]?.size ?? job.size,
      })
      .where(eq(jobs.id, jobId));
  } catch (error) {
    await db
      .update(jobs)
      .set({ estimateState: "failed", estimateError: (error as Error).message })
      .where(eq(jobs.id, jobId));
  }
  announce("jobs");
}
