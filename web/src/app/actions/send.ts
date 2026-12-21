"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getLink } from "@/lib/bambu/monitor";
import { sendCommand, uploadAndPrint } from "@/lib/bambu/send";
import { db } from "@/lib/db";
import { jobs, plateJobs, plates } from "@/lib/db/schema";
import { getPlate, plateRef } from "@/lib/plates";
import { getRole } from "@/lib/role";
import { dataPath } from "@/lib/storage";

export type SendResult = { ok: true } | { ok: false; error: string };

const Send = z.object({
  plateId: z.number().int().positive(),
  /** ams_mapping index (unit × 4 + slot, 254 external), or null for no AMS. */
  amsTray: z.number().int().min(0).max(254).nullable(),
  bedLevelling: z.boolean(),
  flowCali: z.boolean(),
  timelapse: z.boolean(),
});

const IDLE = new Set(["IDLE", "FINISH", "FAILED"]);

/**
 * Upload a ready plate's sliced 3MF to its printer and start it. The plate
 * is "sending" until the printer reports our task running; the tracker
 * takes it from there.
 */
export async function sendPlate(input: z.input<typeof Send>): Promise<SendResult> {
  if ((await getRole()) !== "admin") return { ok: false, error: "Only an admin can start prints." };
  const parsed = Send.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Those send options look wrong." };
  const { plateId, amsTray, bedLevelling, flowCali, timelapse } = parsed.data;

  const plate = await getPlate(plateId);
  if (!plate || plate.status !== "ready" || !plate.outputPath) return { ok: false, error: "Only a sliced, ready plate can be sent." };
  const { printer } = plate;
  if (!printer.host || !printer.serial || !printer.accessCode) return { ok: false, error: `The ${printer.name} has no LAN details yet.` };
  const link = getLink(printer.id);
  if (!link || link.state.connection !== "online") return { ok: false, error: `The ${printer.name} is not connected right now.` };
  if (!IDLE.has(link.state.gcodeState ?? "IDLE")) return { ok: false, error: `The ${printer.name} is busy with another print.` };

  // Claim the plate first, so a double click cannot send it twice.
  const taskName = plateRef(plate.id);
  const claimed = await db
    .update(plates)
    .set({ status: "sending", taskName, amsTray, printError: null, sentAt: new Date() })
    .where(and(eq(plates.id, plate.id), eq(plates.status, "ready")))
    .returning({ id: plates.id });
  if (claimed.length === 0) return { ok: false, error: "Someone else is already sending this plate." };

  try {
    await uploadAndPrint(link, {
      host: printer.host,
      accessCode: printer.accessCode,
      localFile: dataPath(plate.outputPath),
      taskName,
      amsTray,
      bedType: plate.bedType,
      bedLevelling,
      flowCali,
      timelapse,
    });
  } catch (error) {
    await db.update(plates).set({ status: "ready", taskName: null, sentAt: null }).where(eq(plates.id, plate.id));
    revalidatePath(`/plates/${plate.id}`);
    return { ok: false, error: (error as Error).message || "Sending failed." };
  }

  revalidatePath(`/plates/${plate.id}`);
  revalidatePath("/plates");
  return { ok: true };
}

const Control = z.object({ plateId: z.number().int().positive(), action: z.enum(["pause", "resume", "stop"]) });

/** Pause, resume or stop the plate that is on the printer now. */
export async function controlPrint(input: z.input<typeof Control>): Promise<SendResult> {
  if ((await getRole()) !== "admin") return { ok: false, error: "Only an admin can control prints." };
  const parsed = Control.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown action." };
  const plate = await getPlate(parsed.data.plateId);
  if (!plate || !["sending", "printing"].includes(plate.status)) return { ok: false, error: "This plate is not printing." };
  const link = getLink(plate.printerId);
  if (!link || link.state.connection !== "online") return { ok: false, error: "The printer is not connected." };
  if (link.state.subtask !== plate.taskName) return { ok: false, error: "The printer is running something else; use its screen." };
  try {
    await sendCommand(link, parsed.data.action);
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }
  if (parsed.data.action === "stop") {
    // The printer reports FAILED after a stop; mark it now so the page agrees at once.
    await db.transaction(async (tx) => {
      await tx.update(plates).set({ status: "failed", printError: "Stopped from the portal.", finishedAt: new Date() }).where(eq(plates.id, plate.id));
      const items = await tx.select({ jobId: plateJobs.jobId }).from(plateJobs).where(eq(plateJobs.plateId, plate.id));
      if (items.length) await tx.update(jobs).set({ status: "failed" }).where(inArray(jobs.id, items.map((i) => i.jobId)));
    });
    revalidatePath(`/plates/${plate.id}`);
  }
  return { ok: true };
}
