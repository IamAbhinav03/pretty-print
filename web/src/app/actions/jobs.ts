"use server";

import fs from "node:fs";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import { currentUser, refreshEstimate } from "@/lib/jobs";
import { MATERIALS } from "@/lib/materials";
import { dataPath } from "@/lib/storage";

const Size = z.object({ x: z.number(), y: z.number(), z: z.number() });

const NewJob = z.object({
  title: z.string().trim().min(1, "Give it a name.").max(120, "Keep the name under 120 characters."),
  quantity: z.coerce.number().int("Whole prints only.").min(1, "At least one.").max(50, "50 at most — ask in person for more."),
  purpose: z.string().trim().max(2000, "Keep it under 2000 characters.").default(""),
  material: z.enum(MATERIALS.map((m) => m.id) as [string, ...string[]]),
  colourName: z.string().trim().min(1).max(40),
  colourHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  upload: z.object({
    path: z.string().regex(/^uploads\/[0-9a-f-]{36}\.(stl|3mf)$/),
    name: z.string().min(1).max(200),
    bytes: z.number().int().positive(),
    format: z.enum(["stl", "3mf"]),
  }),
  estimate: z
    .object({
      grams: z.number().nullable(),
      seconds: z.number().nullable(),
      size: Size.nullable(),
    })
    .nullable(),
});

export type NewJobInput = z.input<typeof NewJob>;

export type CreateJobResult = {
  error: string;
  fieldErrors?: Partial<Record<keyof NewJobInput, string>>;
};

/**
 * A member sends a model in. The job starts "In review"; if the upload-time
 * estimate had not finished, the slicer weighs it after the response.
 */
export async function createJob(input: NewJobInput): Promise<CreateJobResult> {
  const parsed = NewJob.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: CreateJobResult["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof NewJobInput | undefined;
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { error: "Some of that needs another look.", fieldErrors };
  }
  const data = parsed.data;
  if (!fs.existsSync(dataPath(data.upload.path))) {
    return { error: "The uploaded file has gone missing — add it again." };
  }

  const user = await currentUser();
  const hasEstimate = data.estimate?.grams != null;
  const [job] = await db
    .insert(jobs)
    .values({
      userId: user.id,
      title: data.title,
      quantity: data.quantity,
      purpose: data.purpose,
      materialPref: data.material,
      colourName: data.colourName,
      colourHex: data.colourHex,
      modelPath: data.upload.path,
      modelName: data.upload.name,
      modelBytes: data.upload.bytes,
      modelFormat: data.upload.format,
      size: data.estimate?.size ?? null,
      estimateState: hasEstimate ? "done" : "pending",
      estimateGrams: data.estimate?.grams ?? null,
      estimateSeconds: data.estimate?.seconds != null ? Math.round(data.estimate.seconds) : null,
    })
    .returning({ id: jobs.id });

  if (!job) return { error: "That did not save. Try again." };
  if (!hasEstimate) after(() => refreshEstimate(job.id));

  revalidatePath("/prints");
  revalidatePath("/queue");
  redirect(`/prints/${job.id}?sent=1`);
}
