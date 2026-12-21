"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { syncPrinterLinks } from "@/lib/bambu/monitor";
import { db } from "@/lib/db";
import { printers } from "@/lib/db/schema";
import { BED_TYPES } from "@/lib/print-settings";
import { getRole } from "@/lib/role";

export type PrinterActionResult = { ok: true } | { ok: false; error: string; field?: string };

const Connection = z.object({
  id: z.number().int().positive(),
  host: z
    .string()
    .trim()
    .max(253)
    .regex(/^$|^[a-zA-Z0-9.-]+$/, "An IP address like 192.168.1.40, or a host name."),
  serial: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^$|^[A-Z0-9]{8,20}$/, "The serial is 8–20 letters and digits, from the printer's settings screen."),
  /** Empty means "keep the one saved". */
  accessCode: z
    .string()
    .trim()
    .regex(/^$|^[A-Za-z0-9]{6,12}$/, "The access code is the 8 characters under Settings → Network (LAN)."),
  bedType: z.enum(BED_TYPES),
});

/**
 * Where a printer is on the LAN and how to log in. The access code is
 * write-only from here: the page never shows it back, only whether one is set.
 */
export async function savePrinter(input: z.input<typeof Connection>): Promise<PrinterActionResult> {
  if ((await getRole()) !== "admin") return { ok: false, error: "Only an admin can change printers." };
  const parsed = Connection.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue?.message ?? "Check the details.", field: String(issue?.path[0] ?? "") };
  }
  const { id, host, serial, accessCode, bedType } = parsed.data;
  const rows = await db
    .update(printers)
    .set({
      host: host || null,
      serial: serial || null,
      bedType,
      ...(accessCode ? { accessCode } : {}),
    })
    .where(eq(printers.id, id))
    .returning({ id: printers.id });
  if (rows.length === 0) return { ok: false, error: "That printer no longer exists." };
  await syncPrinterLinks();
  revalidatePath("/printers");
  return { ok: true };
}

/** Forget the saved access code (e.g. after it was reset on the printer). */
export async function clearAccessCode(id: number): Promise<PrinterActionResult> {
  if ((await getRole()) !== "admin") return { ok: false, error: "Only an admin can change printers." };
  await db.update(printers).set({ accessCode: null }).where(eq(printers.id, id));
  await syncPrinterLinks();
  revalidatePath("/printers");
  return { ok: true };
}
