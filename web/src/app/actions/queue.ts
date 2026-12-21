"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import { getRole } from "@/lib/role";

export type QueueActionResult = { ok: true; count: number } | { ok: false; error: string };

const Reject = z.object({
  ids: z.array(z.number().int().positive()).min(1, "Pick at least one print.").max(100),
  remarks: z
    .string()
    .trim()
    .min(4, "Say what needs fixing — the member only sees these remarks.")
    .max(2000, "Keep the remarks under 2000 characters."),
});

/**
 * Send prints back. They leave the queue, but the member still sees the
 * model and the remarks on their ticket. Only jobs still in review can be
 * rejected this way; anything already on its way is left alone.
 */
export async function rejectJobs(input: { ids: number[]; remarks: string }): Promise<QueueActionResult> {
  if ((await getRole()) !== "admin") return { ok: false, error: "Only an admin can send prints back." };
  const parsed = Reject.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That did not look right." };

  const { ids, remarks } = parsed.data;
  const rows = await db
    .update(jobs)
    .set({ status: "rejected", remarks, rejectedAt: new Date() })
    .where(and(inArray(jobs.id, ids), eq(jobs.status, "in_review")))
    .returning({ id: jobs.id });

  if (rows.length === 0) return { ok: false, error: "Those prints are no longer in review." };
  revalidatePath("/queue");
  revalidatePath("/prints");
  for (const { id } of rows) revalidatePath(`/prints/${id}`);
  return { ok: true, count: rows.length };
}

/** Undo a rejection: the print goes back into the queue and the remarks stay on record until it is reviewed again. */
export async function reopenJob(id: number): Promise<QueueActionResult> {
  if ((await getRole()) !== "admin") return { ok: false, error: "Only an admin can reopen prints." };
  const rows = await db
    .update(jobs)
    .set({ status: "in_review", rejectedAt: null })
    .where(and(eq(jobs.id, id), eq(jobs.status, "rejected")))
    .returning({ id: jobs.id });
  if (rows.length === 0) return { ok: false, error: "That print is not rejected." };
  revalidatePath("/queue");
  revalidatePath("/prints");
  revalidatePath(`/prints/${id}`);
  return { ok: true, count: 1 };
}
