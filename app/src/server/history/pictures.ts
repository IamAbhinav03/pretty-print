import fs from "node:fs/promises";
import path from "node:path";

import { eq, sql } from "drizzle-orm";

import { openCamera } from "@server/bambu/camera";
import { db } from "@server/db";
import { printRuns, printers, type PrintRun } from "@server/db/schema";
import { getLink } from "@server/links/monitor";
import { DATA_DIR, dataPath } from "@server/storage";

/*
 * A picture for each print started on a printer, kept with the app so it
 * outlives the file on the printer:
 *   Klipper   the G-code's own thumbnail, from Moonraker (asked for the first time it is shown)
 *   Prusa     PrusaLink's thumbnail of the file (the same)
 *   Bambu     with no card to read a file from: a photo from its camera as the print ends;
 *             prints brought in from Bambu Cloud: the cover the cloud keeps
 * Stored as run-pictures/<run id>.<png|jpg>, named in reported.picture.
 */

const DIR = "run-pictures";
const MAX_BYTES = 4 * 1024 * 1024;

const extOf = (bytes: Uint8Array) => (bytes[0] === 0xff && bytes[1] === 0xd8 ? "jpg" : bytes[0] === 0x89 && bytes[1] === 0x50 ? "png" : null);

export async function keepPicture(runId: string, bytes: Uint8Array): Promise<string | null> {
  const ext = extOf(bytes);
  if (!ext) return null;
  const relative = `${DIR}/${runId}.${ext}`;
  await fs.mkdir(path.join(DATA_DIR, DIR), { recursive: true });
  await fs.writeFile(dataPath(relative), bytes);
  await db
    .update(printRuns)
    .set({ reported: sql`${printRuns.reported} || ${JSON.stringify({ picture: relative })}::jsonb` })
    .where(eq(printRuns.id, runId));
  return relative;
}

/** Nothing to be had (the file is gone, the cloud link ran out): not asked again. */
const giveUp = (runId: string) =>
  db
    .update(printRuns)
    .set({ reported: sql`${printRuns.reported} || '{"pictureMissing":true}'::jsonb` })
    .where(eq(printRuns.id, runId));

const segments = (p: string) => p.split("/").filter(Boolean).map(encodeURIComponent).join("/");

/** The largest thumbnail Moonraker lists for a file, read from the printer. */
async function moonrakerThumb(run: PrintRun): Promise<Uint8Array | "gone" | null> {
  const link = getLink(run.printerId);
  const file = typeof run.reported.moonrakerFile === "string" ? run.reported.moonrakerFile : run.file;
  if (link?.kind !== "moonraker" || !link.getJson || !link.getBytes || !file) return null;
  if (link.state.connection !== "online") return null;
  const meta = (await link.getJson(`/server/files/metadata?filename=${encodeURIComponent(file)}`)) as { result?: { thumbnails?: Array<{ width?: number; relative_path?: string }> } } | null;
  if (!meta) return "gone";
  const thumbs = (meta.result?.thumbnails ?? []).filter((t) => typeof t.relative_path === "string").sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  const best = thumbs[0]?.relative_path;
  if (!best) return "gone";
  const folder = file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : "";
  return (await link.getBytes(`/server/files/gcodes/${segments(folder ? `${folder}/${best}` : best)}`, MAX_BYTES)) ?? "gone";
}

/** PrusaLink's large thumbnail of the file the print came from. */
async function prusaThumb(run: PrintRun): Promise<Uint8Array | "gone" | null> {
  const link = getLink(run.printerId);
  if (link?.kind !== "prusalink" || !link.getBytes) return null;
  if (link.state.connection !== "online") return null;
  const download = typeof run.reported.download === "string" ? run.reported.download : null;
  const thumb = typeof run.reported.prusaThumb === "string" ? run.reported.prusaThumb : download ? download.replace(/^\/(usb|local)\//i, "/thumb/l/$1/") : null;
  if (!thumb) return "gone";
  return (await link.getBytes(thumb, MAX_BYTES)) ?? "gone";
}

/** The cover Bambu Cloud keeps for a print it ran (a signed link that may have run out). */
async function cloudCover(run: PrintRun): Promise<Uint8Array | "gone" | null> {
  const url = typeof run.reported.cover === "string" ? run.reported.cover : null;
  if (!url || !/^https:\/\//.test(url)) return "gone";
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return "gone";
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.length && bytes.length <= MAX_BYTES ? bytes : "gone";
  } catch {
    return null;
  }
}

/** Fetches who asks for the same run at once share. */
const pending = new Map<string, Promise<string | null>>();

/**
 * The stored picture of a run, fetching it the first time when the printer (or the cloud) has one.
 * Null when there is none, or the printer is away for now (then it is asked again later).
 */
export function pictureOf(run: PrintRun): Promise<string | null> {
  if (typeof run.reported.picture === "string") return Promise.resolve(run.reported.picture);
  if (run.source !== "printer" || run.reported.pictureMissing) return Promise.resolve(null);
  let job = pending.get(run.id);
  if (!job) {
    job = (async () => {
      const kind = getLink(run.printerId)?.kind;
      const got = run.reported.imported === "bambu-cloud" ? await cloudCover(run) : kind === "moonraker" ? await moonrakerThumb(run) : kind === "prusalink" ? await prusaThumb(run) : null;
      if (got === "gone") {
        await giveUp(run.id);
        return null;
      }
      return got ? keepPicture(run.id, got) : null;
    })().finally(() => pending.delete(run.id));
    pending.set(run.id, job);
  }
  return job;
}

/** Does this run have, or can it get, a picture: so the page asks for it at all. */
export const mayHavePicture = (run: Pick<PrintRun, "source" | "reported">) =>
  typeof run.reported.picture === "string" || (run.source === "printer" && !run.reported.pictureMissing);

/**
 * A Bambu printer with no card keeps no file to read a thumbnail from: take a photo of the bed
 * from its camera as the print ends instead. Best effort; quiet when the camera is off.
 */
export async function snapBed(runId: string, printerId: string, makeTarget: (p: typeof printers.$inferSelect) => Parameters<typeof openCamera>[0]) {
  const [printer] = await db.select().from(printers).where(eq(printers.id, printerId));
  if (!printer) return;
  try {
    const session = await openCamera(makeTarget(printer), undefined, 25_000);
    session.close();
    await keepPicture(runId, new Uint8Array(session.first));
  } catch {
    // Camera off (LAN liveview), or not answering: no picture this time.
  }
}

export const pictureFile = (relative: string) => dataPath(relative);
