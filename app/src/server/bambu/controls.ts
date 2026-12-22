import { and, eq, inArray } from "drizzle-orm";

import { db } from "@server/db";
import { plates } from "@server/db/schema";
import { announce } from "@server/events";

/**
 * After a stop from the Printers page: if the print was one of our plates
 * (its task name is the printer's subtask), mark it failed now, as the
 * plate page's own Stop does, so every page agrees at once. Prints started
 * elsewhere have no plate and are left alone.
 */
export async function markStoppedPlate(printerId: string, subtask: string | null): Promise<string | null> {
  if (!subtask) return null;
  const stopped = await db
    .update(plates)
    .set({ status: "failed", printError: "Stopped from here.", finishedAt: new Date(), progress: null })
    .where(and(eq(plates.printerId, printerId), eq(plates.taskName, subtask), inArray(plates.status, ["sending", "printing"])))
    .returning({ code: plates.code });
  if (stopped.length === 0) return null;
  announce("plates", "jobs", "queue");
  return stopped[0]!.code;
}
