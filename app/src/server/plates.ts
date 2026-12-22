import { TransactionRollbackError, and, asc, count, desc, eq, inArray, ne, notInArray, type SQL } from "drizzle-orm";

import { getLink } from "@server/bambu/monitor";
import { db, type Db } from "@server/db";
import { jobParts, jobs, plateObjects, plateParts, plates, printers, users, type Job, type JobPart, type Plate, type PlateObject, type PlatePart, type Printer } from "@server/db/schema";
import { announce } from "@server/events";
import { HttpError } from "@server/http";
import { objectCode, partCode, withCode } from "@server/ids";
import { partUrls, personOf, versionOf } from "@server/jobs";
import { SlicerError, slicePlate, sliceProgress, slicerHealth } from "@server/slicer";
import type { NewPlateInput, Person, PlateDetail, PlateView, SlicingView } from "@shared/api";
import { colourOf } from "@shared/filaments";
import { DEFAULT_PRINTER, PRINTER_BEDS, type PrinterId } from "@shared/geometry/printers";
import { toBambuOverrides } from "@shared/print-settings";
import { HOLDING_PLATE_STATUSES } from "@shared/progress";
import { EDITABLE_PLATE_STATUSES, type JobState, type PlateStatus } from "@shared/status";

export const bedOf = (printer: Pick<Printer, "model">): PrinterId =>
  (Object.keys(PRINTER_BEDS) as PrinterId[]).find((id) => PRINTER_BEDS[id].name === printer.model) ?? DEFAULT_PRINTER;

export function listPrinters(): Promise<Printer[]> {
  return db.select().from(printers).orderBy(asc(printers.name));
}

/* ---------- loading ---------- */

type Item = PlatePart & { part: JobPart; job: Job; owner: Person };
export type PlateRow = Plate & { printer: Printer; creator: Person; items: Item[]; objects: PlateObject[] };

async function withEverything(rows: Plate[]): Promise<PlateRow[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [allPrinters, creators, items, objects] = await Promise.all([
    db.select().from(printers),
    db
      .select({ id: users.id, code: users.code, name: users.name })
      .from(users)
      .where(inArray(users.id, [...new Set(rows.map((r) => r.createdBy))])),
    db
      .select({ item: plateParts, part: jobParts, job: jobs, owner: { id: users.id, code: users.code, name: users.name } })
      .from(plateParts)
      .innerJoin(jobParts, eq(jobParts.id, plateParts.partId))
      .innerJoin(jobs, eq(jobs.id, jobParts.jobId))
      .innerJoin(users, eq(users.id, jobs.ownerId))
      .where(inArray(plateParts.plateId, ids))
      .orderBy(asc(plateParts.position)),
    db.select().from(plateObjects).where(inArray(plateObjects.plateId, ids)).orderBy(asc(plateObjects.n)),
  ]);
  return rows.map((plate) => ({
    ...plate,
    printer: allPrinters.find((p) => p.id === plate.printerId)!,
    creator: creators.find((u) => u.id === plate.createdBy) ?? { id: plate.createdBy, code: "U-????", name: "Unknown" },
    items: items.filter((i) => i.item.plateId === plate.id).map((i) => ({ ...i.item, part: i.part, job: i.job, owner: i.owner })),
    objects: objects.filter((o) => o.plateId === plate.id),
  }));
}

export async function getPlate(code: string): Promise<PlateRow | null> {
  const rows = await db.select().from(plates).where(eq(plates.code, code)).limit(1);
  return (await withEverything(rows))[0] ?? null;
}

export async function getPlateById(id: string): Promise<PlateRow | null> {
  const rows = await db.select().from(plates).where(eq(plates.id, id)).limit(1);
  return (await withEverything(rows))[0] ?? null;
}

/** Newest first. Taken-apart plates only when asked for. */
export async function listPlates(opts: { status?: PlateStatus; includeCancelled?: boolean } = {}): Promise<PlateView[]> {
  const where: SQL | undefined = opts.status ? eq(plates.status, opts.status) : opts.includeCancelled ? undefined : notInArray(plates.status, ["cancelled"]);
  const rows = await db.select().from(plates).where(where).orderBy(desc(plates.createdAt)).limit(300);
  return (await withEverything(rows)).map(toPlateView);
}

/* ---------- views ---------- */

export function toPlateView(plate: PlateRow): PlateView {
  const { printer } = plate;
  const copiesOf = (partId: string) => plate.objects.filter((o) => o.partId === partId).length;
  return {
    id: plate.id,
    code: plate.code,
    name: plate.name,
    status: plate.status,
    revision: plate.revision,
    printer: { id: printer.id, code: printer.code, name: printer.name, bed: bedOf(printer), connected: getLink(printer.id)?.state.connection === "online" },
    filament: plate.material,
    colourName: plate.colourName,
    colourHex: plate.colourHex,
    processPreset: plate.processPreset,
    filamentPreset: plate.filamentPreset,
    bedType: plate.bedType,
    settings: plate.settings,
    notes: plate.notes,
    grams: plate.grams,
    seconds: plate.seconds,
    supportUsed: plate.supportUsed,
    hasFile: Boolean(plate.outputPath),
    editable: (EDITABLE_PLATE_STATUSES as readonly PlateStatus[]).includes(plate.status),
    demo: plate.demo,
    taskName: plate.taskName,
    error: plate.error,
    errorDetail: plate.errorDetail,
    printError: plate.printError,
    sendQueued: Boolean(plate.sendOptions),
    sendError: plate.sendError,
    progress: plate.progress ?? null,
    pictureUrl: plate.thumbPath ? `/api/plates/${plate.code}/picture?v=${versionOf(plate.thumbPath)}` : null,
    items: plate.items.map(({ part, job, owner }) => ({
      partId: part.id,
      partCode: partCode(job.code, part.n),
      jobCode: job.code,
      jobTitle: job.title,
      modelName: part.modelName,
      owner,
      copies: copiesOf(part.id),
      quantity: part.quantity,
      colourHex: part.colourHex,
      pictureUrl: partUrls(part).pictureUrl,
    })),
    objectCount: plate.objects.length,
    createdBy: plate.creator,
    createdAt: plate.createdAt.toISOString(),
    slicedAt: plate.slicedAt?.toISOString() ?? null,
    sentAt: plate.sentAt?.toISOString() ?? null,
    finishedAt: plate.finishedAt?.toISOString() ?? null,
  };
}

export function toPlateDetail(plate: PlateRow): PlateDetail {
  return {
    ...toPlateView(plate),
    parts: plate.items.map(({ part, job, paint }) => ({
      partId: part.id,
      partCode: partCode(job.code, part.n),
      jobCode: job.code,
      title: job.title,
      modelFormat: part.modelFormat,
      meshUrl: partUrls(part).meshUrl,
      colourHex: part.colourHex,
      paint,
      objects: plate.objects
        .filter((o) => o.partId === part.id)
        .map((o) => ({ id: o.id, code: objectCode(plate.code, o.n), n: o.n, partId: o.partId, matrix: o.matrix })),
    })),
  };
}

/* ---------- putting copies on plates ---------- */

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** "J-XXXXX is … so it cannot go on a plate." */
const STATE_WORDS: Record<JobState, string> = {
  review: "still in review (approve it first)",
  active: "in the queue",
  sent_back: "rejected",
  rejected: "rejected",
  done: "done",
  withdrawn: "cancelled",
};

/**
 * Make sure every part has enough copies waiting, holding each part's row so
 * two admins cannot plan the same copies at once. Copies on `exceptPlateId`
 * count as free (that plate is being changed). Answers 409 with the reason.
 */
export async function claimCopies(tx: Tx, wants: Map<string, number>, exceptPlateId?: string) {
  const ids = [...wants.keys()].sort();
  if (ids.length === 0) return;
  const rows = await tx
    .select({ id: jobParts.id, n: jobParts.n, quantity: jobParts.quantity, rejectedAt: jobParts.rejectedAt, jobCode: jobs.code, state: jobs.state })
    .from(jobParts)
    .innerJoin(jobs, eq(jobs.id, jobParts.jobId))
    .where(inArray(jobParts.id, ids))
    .orderBy(asc(jobParts.id))
    .for("update", { of: jobParts });
  if (rows.length !== ids.length) throw new HttpError(409, "One of these parts is no longer there. Go back and pick again.");
  const held = await tx
    .select({ partId: plateObjects.partId, n: count() })
    .from(plateObjects)
    .innerJoin(plates, eq(plates.id, plateObjects.plateId))
    .where(and(inArray(plateObjects.partId, ids), inArray(plates.status, HOLDING_PLATE_STATUSES), exceptPlateId ? ne(plates.id, exceptPlateId) : undefined))
    .groupBy(plateObjects.partId);
  const heldOf = new Map(held.map((h) => [h.partId, h.n]));
  for (const row of rows) {
    const code = partCode(row.jobCode, row.n);
    if (row.state !== "active") throw new HttpError(409, `${row.jobCode} is ${STATE_WORDS[row.state]}, so it cannot go on a plate.`);
    if (row.rejectedAt) throw new HttpError(409, `${code} was rejected, so it cannot go on a plate.`);
    const free = row.quantity - (heldOf.get(row.id) ?? 0);
    const want = wants.get(row.id)!;
    if (want > free) {
      throw new HttpError(409, free <= 0 ? `Every copy of ${code} is already on a plate.` : `Only ${free} ${free === 1 ? "copy" : "copies"} of ${code} ${free === 1 ? "is" : "are"} waiting, not ${want}.`);
    }
  }
}

/** How many copies of each part a set of plates asks for. */
export function wanted(list: ReadonlyArray<Pick<NewPlateInput, "parts">>): Map<string, number> {
  const out = new Map<string, number>();
  for (const plate of list) for (const part of plate.parts) out.set(part.partId, (out.get(part.partId) ?? 0) + part.matrices.length);
  return out;
}

/** The copies a plate already holds, per part. */
export const heldBy = (plate: Pick<PlateRow, "objects">) => {
  const out = new Map<string, number>();
  for (const o of plate.objects) out.set(o.partId, (out.get(o.partId) ?? 0) + 1);
  return out;
};

/** Check a plate's printer and filament before anything is written. */
export async function resolvePlateInput(input: NewPlateInput) {
  const [printer] = await db.select().from(printers).where(eq(printers.code, input.printerCode)).limit(1);
  if (!printer) throw new HttpError(400, "That printer no longer exists.", { printerCode: "Pick a printer." });
  const colour = colourOf(input.filament, input.colourName);
  if (!colour) throw new HttpError(400, "Pick a colour.", { colourName: "Pick a colour." });
  const seen = new Set<string>();
  for (const part of input.parts) {
    if (seen.has(part.partId)) throw new HttpError(400, "A part is on the plate twice. Put all its copies in one place.");
    seen.add(part.partId);
  }
  return { printer, colour };
}

/** Write a plate's parts and objects (numbered 1, 2, 3… in order). */
export async function writeContents(tx: Tx, plateId: string, parts: NewPlateInput["parts"]) {
  await tx.insert(plateParts).values(parts.map((p, position) => ({ plateId, partId: p.partId, paint: p.paint, position })));
  let n = 0;
  const objects = parts.flatMap((p) => p.matrices.map((matrix) => ({ plateId, partId: p.partId, n: (n += 1), matrix })));
  for (let i = 0; i < objects.length; i += 500) await tx.insert(plateObjects).values(objects.slice(i, i + 500));
}

/** Insert a plate row with a fresh code, inside a transaction (a savepoint per try). */
export function insertPlate(tx: Tx, values: Omit<typeof plates.$inferInsert, "code">) {
  return withCode("plate", (code) =>
    tx.transaction(async (sp) => {
      const [row] = await sp
        .insert(plates)
        .values({ ...values, code })
        .returning();
      return row!;
    }),
  );
}

/** Turn a rollback into the 409 that caused it. */
export async function inTransaction<T>(run: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await db.transaction(run);
  } catch (error) {
    if (error instanceof TransactionRollbackError) throw new HttpError(409, "Someone else changed this at the same moment. Try again.");
    throw error;
  }
}

/* ---------- slicing ---------- */

/** The slicer's name for one version of a plate, so its progress can be asked for. */
export const jobOf = (plate: Pick<Plate, "id" | "revision">) => `${plate.id}:${plate.revision}`;

/**
 * Demo plates are made up: their weights and times are invented and they
 * have no file. One is sliced for real only when someone asks (an edit, or
 * "Slice it for a preview"), and every such ask is a new revision, so a demo
 * plate past revision 1 is a real slice and the seeded ones are not.
 */
export const slicedForReal = (plate: Pick<Plate, "demo" | "revision">) => !plate.demo || plate.revision > 1;

/** Plates being sliced for a preview only, keeping their status (printed demo plates). */
const previewing = new Set<string>();

/**
 * Slice a plate that is in the "slicing" state and record the outcome. Runs
 * in the background, so nothing here throws. If the plate was edited or
 * moved by hand meanwhile, the newer version stands.
 *
 * With `keepStatus` it slices whatever the status (a printed demo plate, to
 * preview it) and only adds the file and what the slicer predicted.
 */
export async function runSlice(plateId: string, { keepStatus = false }: { keepStatus?: boolean } = {}) {
  const plate = await getPlateById(plateId);
  if (!plate || (!keepStatus && plate.status !== "slicing")) return;
  const revision = plate.revision;
  const current = keepStatus
    ? and(eq(plates.id, plate.id), eq(plates.revision, revision))
    : and(eq(plates.id, plate.id), eq(plates.status, "slicing"), eq(plates.revision, revision));
  if (keepStatus) previewing.add(plate.id);
  try {
    const result = await slicePlate({
      objects: plate.items.map(({ part, job, paint }) => ({
        file: part.modelPath,
        name: `${partCode(job.code, part.n)} ${job.title}`,
        transforms: plate.objects.filter((o) => o.partId === part.id).map((o) => o.matrix),
        paint,
        filament: 1,
      })),
      machine: plate.printer.machinePreset,
      process: plate.processPreset,
      filaments: [plate.filamentPreset],
      bedType: plate.bedType,
      overrides: toBambuOverrides(plate.settings),
      arrange: false,
      output: `plates/${plate.code}-r${revision}.3mf`,
      job: jobOf(plate),
    });
    await db
      .update(plates)
      .set({
        ...(keepStatus ? {} : { status: "ready" as const, error: null, errorDetail: null }),
        outputPath: result.output,
        outputBytes: result.bytes,
        grams: result.grams,
        seconds: Math.round(result.seconds),
        plateCount: result.plates,
        supportUsed: result.supportUsed,
        warnings: result.warnings,
        slicedAt: new Date(),
      })
      .where(current);
  } catch (error) {
    const message = error instanceof SlicerError ? error.message : "Slicing stopped unexpectedly.";
    const detail = error instanceof SlicerError ? (error.detail ?? null) : String(error);
    console.error(`[plates] slicing ${plate.code} failed:`, message, detail ?? "");
    // Its copies go back to waiting by themselves: a failed plate holds none.
    // A preview that failed leaves the plate as it was.
    if (!keepStatus) await db.update(plates).set({ status: "failed", error: message, errorDetail: detail }).where(current);
  } finally {
    previewing.delete(plate.id);
  }
  announce("plates", "jobs", "queue");
}

/**
 * Slice whatever was mid-slice when the server last stopped. Demo plates
 * stay as they are, unless someone asked for one to be sliced for real.
 */
export async function resumeSlicing() {
  const rows = await db
    .select({ id: plates.id, demo: plates.demo, revision: plates.revision })
    .from(plates)
    .where(eq(plates.status, "slicing"));
  for (const row of rows) if (slicedForReal(row)) await runSlice(row.id);
}

/** A demo plate that has not printed can go back to slicing; one that has keeps its story. */
const reslices = (plate: PlateRow) => plate.status === "ready" || plate.status === "slicing" || (plate.status === "failed" && !plate.printError);

/**
 * Slice a demo plate for real, to preview it. It stays a demo plate, so it
 * still cannot be sent. One that has not printed goes back to slicing (and
 * then ready); a printed one keeps its status and only gains the file.
 * Answers the HTTP error to show when it cannot.
 */
export async function sliceDemo(plate: PlateRow): Promise<void> {
  if (!plate.demo) throw new HttpError(409, "Only demo plates are sliced this way. Edit the plate to slice it again.");
  if (plate.status === "cancelled") throw new HttpError(409, "This plate was taken apart, so there is nothing to slice.");
  if (plate.outputPath) throw new HttpError(409, "It is sliced already.");
  if (previewing.has(plate.id) || (plate.status === "slicing" && slicedForReal(plate))) throw new HttpError(409, "It is being sliced right now.");
  const keepStatus = !reslices(plate);
  const claimed = await inTransaction(async (tx) => {
    const [row] = await tx.select({ status: plates.status, revision: plates.revision }).from(plates).where(eq(plates.id, plate.id)).for("update");
    if (!row || row.revision !== plate.revision || row.status !== plate.status) return false;
    // A failed plate let go of its copies; slicing it again takes them back.
    if (plate.status === "failed") await claimCopies(tx, heldBy(plate), plate.id);
    await tx
      .update(plates)
      .set({ revision: row.revision + 1, ...(keepStatus ? {} : { status: "slicing" as const, error: null, errorDetail: null, finishedAt: null }) })
      .where(eq(plates.id, plate.id));
    return true;
  });
  if (!claimed) throw new HttpError(409, "Someone else changed this plate a moment ago. Try again.");
  void runSlice(plate.id, { keepStatus });
  announce("plates", "jobs", "queue");
}

/**
 * Where a plate's slice is up to, from the slicer itself. A plate waiting
 * for its turn in this server (after a restart) is not in the slicer yet:
 * that counts as waiting too.
 */
export async function slicingOf(plate: PlateRow): Promise<SlicingView> {
  const quiet: SlicingView = { state: "idle", ahead: null, percent: null, stage: null, queuedAt: null, startedAt: null, real: null };
  const live = plate.status === "slicing" || previewing.has(plate.id);
  if (!live) {
    if (plate.outputPath) return { ...quiet, state: "done", percent: 100 };
    if (plate.status === "failed" && !plate.printError) return { ...quiet, state: "failed", stage: plate.error };
    return quiet;
  }
  if (!slicedForReal(plate)) return { ...quiet, state: "demo" };
  const said = await sliceProgress(jobOf(plate)).catch(() => null);
  if (!said || said.state === "unknown") return { ...quiet, state: "waiting", percent: 0 };
  // Finished in the slicer, and being written down here: a moment from ready.
  if (said.state === "done" || said.state === "failed") return { ...quiet, state: "slicing", percent: said.state === "done" ? 100 : said.percent, stage: "Saving the file", queuedAt: said.queuedAt, startedAt: said.startedAt, real: said.real ?? null };
  return { state: said.state, ahead: said.ahead, percent: said.percent, stage: said.stage, queuedAt: said.queuedAt, startedAt: said.startedAt, real: said.real ?? null };
}

/** Wait until the slicer answers, for work queued as the stack starts. */
export async function slicerReady(timeoutMs = 5 * 60_000): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const ok = await slicerHealth().then(
      (h) => h.ok,
      () => false,
    );
    if (ok) return true;
    await new Promise((r) => setTimeout(r, 3000));
  }
  return false;
}

export type { Db };
