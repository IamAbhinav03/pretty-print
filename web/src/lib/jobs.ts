import "server-only";

import { and, asc, desc, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { jobs, users, type Job, type User } from "@/lib/db/schema";
import { getRole } from "@/lib/role";
import { estimate } from "@/lib/slicer";
import { materialById } from "@/lib/materials";

/** The display reference on every ticket, e.g. PP-104. */
export function jobRef(id: number) {
  return `PP-${100 + id}`;
}

/**
 * Test mode: there is no login, so "who am I" is the seeded user for the
 * role the header tag is set to.
 */
export async function currentUser(): Promise<User> {
  const role = await getRole();
  const [user] = await db.select().from(users).where(eq(users.role, role)).orderBy(asc(users.id)).limit(1);
  if (!user) throw new Error(`No seeded ${role} user — has the database been migrated?`);
  return user;
}

export type JobWithOwner = Job & { owner: Pick<User, "id" | "name"> };

async function attachOwners(rows: Job[]): Promise<JobWithOwner[]> {
  if (rows.length === 0) return [];
  const ids = [...new Set(rows.map((r) => r.userId))];
  const owners = await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ids));
  const byId = new Map(owners.map((o) => [o.id, o]));
  return rows.map((r) => ({ ...r, owner: byId.get(r.userId) ?? { id: r.userId, name: "Unknown" } }));
}

/** A member's own jobs, newest first. */
export async function listJobsFor(userId: number) {
  const rows = await db.select().from(jobs).where(eq(jobs.userId, userId)).orderBy(desc(jobs.createdAt));
  return attachOwners(rows);
}

/** Every job (admin views), optionally filtered by status. */
export async function listAllJobs(statuses?: Job["status"][]) {
  const rows = await db
    .select()
    .from(jobs)
    .where(statuses?.length ? inArray(jobs.status, statuses) : undefined)
    .orderBy(asc(jobs.createdAt));
  return attachOwners(rows);
}

/**
 * One job, if this person may see it: their own, or any for the admin.
 * Anything else is "not found" — never "forbidden", which would confirm
 * the job exists.
 */
export async function getVisibleJob(id: number, viewer: User): Promise<JobWithOwner | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const where = viewer.role === "admin" ? eq(jobs.id, id) : and(eq(jobs.id, id), eq(jobs.userId, viewer.id));
  const [row] = await db.select().from(jobs).where(where).limit(1);
  if (!row) return null;
  const [withOwner] = await attachOwners([row]);
  return withOwner ?? null;
}

/**
 * Slice a job's model with the estimate presets and store grams and time.
 * Used when a job was submitted before its upload-time estimate finished.
 */
export async function refreshEstimate(jobId: number) {
  const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
  if (!job) return;
  try {
    const result = await estimate(job.modelPath, { filament: materialById(job.materialPref).estimatePreset });
    const size = result.objects[0]?.size ?? job.size;
    await db
      .update(jobs)
      .set({
        estimateState: "done",
        estimateGrams: result.grams,
        estimateSeconds: result.seconds,
        estimateError: null,
        size: size ?? null,
      })
      .where(eq(jobs.id, jobId));
  } catch (error) {
    await db
      .update(jobs)
      .set({ estimateState: "failed", estimateError: (error as Error).message })
      .where(eq(jobs.id, jobId));
  }
}
