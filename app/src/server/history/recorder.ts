import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";

import { db } from "@server/db";
import { plates, printRuns, printers, type PrintRun } from "@server/db/schema";
import { announce } from "@server/events";
import { getLink, onPrinterState } from "@server/links/monitor";
import { endedOf } from "@server/printer-jobs";
import type { RunAlert, RunFilament } from "@shared/history";
import { alertsOf, type PrinterState } from "@shared/printer-state";

import { keepPicture, snapBed } from "./pictures";
import { bambuSliceInfo, withLoadedFilament, gramsFromHistory, parseBgcodeHead, parseGcodeTail, parseMoonrakerMetadata, parsePrusaJob, prusaDownloadPath, type RunDetails } from "./details";
import { RUNNING_STATES, decide, filamentsFromState, pickPlate, type OpenRun, type RunAction, type RunProgress } from "./runs";

/**
 * Writes the print history: follows every printer's reports (the same stream
 * the plate tracker reads), keeps one open run per printer, and fills in
 * what the printer itself can say about a print the portal did not send.
 */

/** A run's progress is written at most this often; status changes always are. */
const WRITE_EVERY_MS = 10_000;
/** Moonraker writes its history entry a moment after the print ends. */
const HISTORY_DELAY_MS = 3_000;

/** The open run on each printer, as of the latest report (not always written yet). */
const open = new Map<string, OpenRun>();
const lastWrite = new Map<string, number>();
/**
 * Outside Bambu runs: a printer without a card keeps no .3mf to read. The
 * printer's own mapping (the trays the print uses) says the filaments; when it
 * does not say, the trays seen feeding once it really prints are gathered instead.
 */
type Fed = { runId: string; keys: Set<string>; filaments: RunFilament[]; mapped: string | null };
const fed = new Map<string, Fed>();

/** The problems already noted on each printer's open run, by their words. */
const noted = new Map<string, { runId: string; words: Set<string> }>();

/** Problems the printer reports now that the open run has not noted yet. */
function newAlerts(printerId: string, state: PrinterState) {
  const run = open.get(printerId);
  if (!run) return [];
  const seen = noted.get(printerId);
  const words = seen?.runId === run.id ? seen.words : null;
  return alertsOf(state).filter((a) => !words?.has(a.words));
}

/** The tray feeding now, as a filament, when the printer says one. */
function feeding(state: PrinterState): { key: string; filament: RunFilament } | null {
  if (state.trayNow === null) return null;
  const tray = state.trays.find((t) => t.index === state.trayNow && (t.type || t.colour));
  if (!tray) return null;
  const filament = filamentsFromState("bambu", { ...state, trays: [tray] })[0];
  return filament ? { key: `${filament.type}|${filament.colourHex}`, filament } : null;
}

/** The trays the print in hand uses, from the printer's mapping; null when it does not say. */
function mappedFilaments(state: PrinterState): { key: string; filaments: RunFilament[] } | null {
  const used = (state.mapping ?? []).filter((i) => i !== 65535);
  if (!used.length) return null;
  const filaments: RunFilament[] = [];
  const keys = new Set<string>();
  for (const index of used) {
    const tray = state.trays.find((t) => t.index === index && (t.type || t.colour));
    const filament = tray && filamentsFromState("bambu", { ...state, trays: [tray] })[0];
    if (!filament) continue;
    const key = `${filament.type}|${filament.colourHex}`;
    if (keys.has(key)) continue;
    keys.add(key);
    filaments.push(filament);
  }
  return filaments.length ? { key: [...keys].join(","), filaments } : null;
}

/** The filaments an outside Bambu run should now have, or null when nothing changes. */
function trayChange(seen: Fed, state: PrinterState): { filaments: RunFilament[]; mapped: string | null; keys: Set<string> } | null {
  const mapped = mappedFilaments(state);
  if (mapped) return mapped.key === seen.mapped ? null : { filaments: mapped.filaments, mapped: mapped.key, keys: new Set(mapped.key.split(",")) };
  // No mapping: gather trays, but not while it prepares, when tray_now is still the last print's.
  if (seen.mapped || state.gcodeState !== "RUNNING") return null;
  const tray = feeding(state);
  if (!tray || seen.keys.has(tray.key)) return null;
  return { filaments: [...seen.filaments, tray.filament], mapped: null, keys: new Set([...seen.keys, tray.key]) };
}

const toOpen = (row: PrintRun): OpenRun => ({
  id: row.id,
  subtask: String(row.reported.subtask ?? row.file ?? row.name),
  status: row.status === "paused" ? "paused" : "printing",
  percent: row.percent,
  layer: row.layer,
  totalLayers: row.totalLayers,
  remainingMinutes: row.remainingMinutes,
});

export async function startRecorder() {
  try {
    await backfillOnce();
    // A restart in the middle of a print: pick the runs up again rather than open new ones.
    const rows = await db.select().from(printRuns).where(isNull(printRuns.endedAt)).orderBy(desc(printRuns.startedAt));
    const stale: string[] = [];
    for (const row of rows) {
      if (open.has(row.printerId)) stale.push(row.id);
      else open.set(row.printerId, toOpen(row));
    }
    for (const row of rows) {
      if (open.get(row.printerId)?.id !== row.id || !Array.isArray(row.reported.alerts)) continue;
      noted.set(row.printerId, { runId: row.id, words: new Set((row.reported.alerts as RunAlert[]).map((a) => a.words)) });
    }
    const bambu = new Set((await db.select({ id: printers.id }).from(printers).where(eq(printers.link, "bambu"))).map((p) => p.id));
    for (const row of rows) {
      if (row.source !== "printer" || !bambu.has(row.printerId) || open.get(row.printerId)?.id !== row.id || row.reported.details) continue;
      fed.set(row.printerId, { runId: row.id, keys: new Set(row.filaments.map((f) => `${f.type}|${f.colourHex}`)), filaments: [...row.filaments], mapped: null });
    }
    if (stale.length) await db.update(printRuns).set({ status: "cancelled", endedAt: new Date(), error: null }).where(inArray(printRuns.id, stale));
  } catch (error) {
    console.error("[history] could not start:", error);
  }

  // Imported jobs whose end Moonraker wrote as 0 (1970): end them after their print time instead.
  await db
    .update(printRuns)
    .set({ endedAt: sql`${printRuns.startedAt} + make_interval(secs => greatest(coalesce((${printRuns.reported}->>'printSeconds')::float8, 0), 0))` })
    .where(sql`${printRuns.endedAt} < ${printRuns.startedAt}`)
    .catch((error) => console.error("[history] could not fix end times:", error));

  // Once the printers have had time to connect.
  setTimeout(() => {
    void repairMoonrakerRuns().catch((error) => console.error("[history] repair:", error));
    void repairPrusaRuns().catch((error) => console.error("[history] repair:", error));
  }, 60_000).unref?.();

  const queue = new Map<string, Promise<void>>();
  onPrinterState((printerId, state) => {
    // Cheap exits before queueing: most reports change nothing.
    if (state.connection !== "online" || !state.gcodeState) return;
    const seen = fed.get(printerId);
    const newTray = seen !== undefined && trayChange(seen, state) !== null;
    if (!newTray && newAlerts(printerId, state).length === 0 && decide(open.get(printerId) ?? null, state).length === 0) return;
    const next = (queue.get(printerId) ?? Promise.resolve()).then(() => handle(printerId, state)).catch((error) => console.error(`[history] printer ${printerId}:`, error));
    queue.set(printerId, next);
  });
}

async function handle(printerId: string, state: PrinterState) {
  await noteTray(printerId, state);
  const actions = decide(open.get(printerId) ?? null, state);
  // A problem reported as the print ends (a failure) belongs to the run it ended.
  if (!actions.some((a) => a.kind === "open")) await noteAlerts(printerId, state);
  for (const action of actions) {
    if (action.kind === "open") await openRun(printerId, state, action);
    else if (action.kind === "update") await updateRun(printerId, action);
    else await closeRun(printerId, action, state);
  }
}

/** Brings an outside Bambu run's filaments up to date with the printer's mapping, or the trays seen feeding. */
async function noteTray(printerId: string, state: PrinterState) {
  const seen = fed.get(printerId);
  const change = seen && RUNNING_STATES.has(state.gcodeState ?? "") ? trayChange(seen, state) : null;
  if (!seen || !change) return;
  Object.assign(seen, change);
  await db.update(printRuns).set({ filaments: seen.filaments }).where(eq(printRuns.id, seen.runId));
  announce("history");
}

/** Keeps what the printer says is wrong on the open run, so the history shows why it paused. */
async function noteAlerts(printerId: string, state: PrinterState) {
  const fresh = newAlerts(printerId, state);
  const run = open.get(printerId);
  if (!fresh.length || !run) return;
  let seen = noted.get(printerId);
  if (seen?.runId !== run.id) noted.set(printerId, (seen = { runId: run.id, words: new Set() }));
  const at = new Date().toISOString();
  const add: RunAlert[] = fresh.map((a) => ({ code: a.code, words: a.words, at }));
  for (const a of fresh) seen.words.add(a.words);
  await db
    .update(printRuns)
    .set({ reported: sql`jsonb_set(${printRuns.reported}, '{alerts}', coalesce(${printRuns.reported}->'alerts', '[]'::jsonb) || ${JSON.stringify(add)}::jsonb)` })
    .where(eq(printRuns.id, run.id));
  announce("history");
}

const progressSet = (p: RunProgress) => ({ status: p.status, percent: p.percent, layer: p.layer, totalLayers: p.totalLayers, remainingMinutes: p.remainingMinutes });

async function openRun(printerId: string, state: PrinterState, action: Extract<RunAction, { kind: "open" }>) {
  const subtask = action.subtask;
  const candidates = await db.select().from(plates).where(and(eq(plates.printerId, printerId), eq(plates.taskName, subtask)));
  const plate = pickPlate(candidates, subtask);
  const kind = getLink(printerId)?.kind;
  // Bambu: the print's own mapping; a tray seen feeding only once it really prints (while preparing it is the last print's).
  const mapped = !plate && kind === "bambu" ? mappedFilaments(state) : null;
  const tray = !plate && kind === "bambu" && !mapped && state.gcodeState === "RUNNING" ? feeding(state) : null;
  const filaments: RunFilament[] = plate
    ? [{ type: plate.material, colourHex: plate.colourHex.toLowerCase(), grams: plate.grams }]
    : kind === "bambu"
      ? (mapped?.filaments ?? (tray ? [tray.filament] : []))
      : filamentsFromState(kind, state);
  const [row] = await db
    .insert(printRuns)
    .values({
      printerId,
      plateId: plate?.id ?? null,
      source: plate ? "portal" : "printer",
      sentBy: plate?.sentBy ?? null,
      name: plate?.name ?? subtask,
      file: subtask,
      ...progressSet(action.progress),
      filaments,
      gramsEstimated: plate?.grams ?? null,
      reported: { subtask },
    })
    .returning();
  open.set(printerId, { id: row!.id, subtask, ...action.progress });
  if (!plate && kind === "bambu") fed.set(printerId, { runId: row!.id, keys: new Set(mapped ? mapped.key.split(",") : tray ? [tray.key] : []), filaments, mapped: mapped?.key ?? null });
  else fed.delete(printerId);
  lastWrite.set(printerId, Date.now());
  announce("history", "printers");
  console.log(`[history] ${row!.source} run started on ${printerId}: ${row!.name}`);
  void enrichOpen(row!).catch(() => {});
}

async function updateRun(printerId: string, action: Extract<RunAction, { kind: "update" }>) {
  const was = open.get(printerId)!;
  open.set(printerId, { ...was, ...action.progress });
  if (!action.statusChanged && Date.now() - (lastWrite.get(printerId) ?? 0) < WRITE_EVERY_MS) return;
  lastWrite.set(printerId, Date.now());
  await db.update(printRuns).set(progressSet(action.progress)).where(eq(printRuns.id, was.id));
  announce("history");
}

async function closeRun(printerId: string, action: Extract<RunAction, { kind: "close" }>, state: PrinterState) {
  const was = open.get(printerId)!;
  open.delete(printerId);
  lastWrite.delete(printerId);
  const seen = fed.get(printerId);
  fed.delete(printerId);
  noted.delete(printerId);
  // No tray was ever seen feeding (an external spool, or a print too short to tell): say what was loaded, as before.
  const fallback = seen?.runId === was.id && seen.filaments.length === 0 ? { filaments: filamentsFromState("bambu", state) } : {};
  const [row] = await db
    .update(printRuns)
    .set({ ...progressSet(action.progress), ...fallback, status: action.status, error: action.error, endedAt: new Date() })
    .where(eq(printRuns.id, was.id))
    .returning();
  // The printer's page shows the last print started on it: tell it once the run is written.
  announce("history", "printers");
  if (row) {
    console.log(`[history] run ${row.name} on ${printerId}: ${action.status}`);
    // A Bambu print with no file to read a picture from: a photo of the bed from its camera, as it ends.
    if (row.source === "printer" && getLink(printerId)?.kind === "bambu" && typeof row.reported.picture !== "string")
      void import("@server/routes/printers").then(({ cameraOf }) => snapBed(row.id, printerId, cameraOf)).then(() => announce("history", "printers"));
    void enrichClose(row, printerId).catch(() => {});
  }
}

/** Merge details into a run: what the file tells fills in outside runs; portal runs keep what the plate said. */
async function applyDetails(run: PrintRun, details: RunDetails, extraReported: Record<string, unknown> = {}) {
  if (details.picture && run.source === "printer") await keepPicture(run.id, details.picture).catch(() => {});
  const outside = run.source === "printer";
  const set: Partial<typeof printRuns.$inferInsert> = {};
  if (details.file) set.file = details.file;
  if (outside && details.filaments?.length) {
    set.filaments = details.filaments;
    // The file's word beats the trays seen feeding.
    if (fed.get(run.printerId)?.runId === run.id) fed.delete(run.printerId);
  }
  if (outside && details.gramsEstimated != null) set.gramsEstimated = details.gramsEstimated;
  const reported = { ...extraReported, details: details.raw };
  await db
    .update(printRuns)
    .set({ ...set, reported: sql`${printRuns.reported} || ${JSON.stringify(reported)}::jsonb` })
    .where(eq(printRuns.id, run.id));
  announce("history", "printers");
}

/** Best-effort, never throws out: the printer's own word about the file and its filament. */
async function enrichOpen(run: PrintRun) {
  const link = getLink(run.printerId);
  if (!link) return;
  if (link.kind === "moonraker" && link.getJson) {
    const stats = (await link.getJson("/printer/objects/query?print_stats")) as any;
    const filename = stats?.result?.status?.print_stats?.filename;
    if (typeof filename !== "string" || !filename) return;
    let details = parseMoonrakerMetadata(await link.getJson(`/server/files/metadata?filename=${encodeURIComponent(filename)}`));
    // A U1 says what is really loaded in each toolhead; the file only names the slicer's profiles.
    if (details) details = withLoadedFilament(details, await link.getJson("/printer/objects/query?print_task_config"));
    await applyDetails(run, { ...(details ?? { raw: {} }), file: filename }, { moonrakerFile: filename, slotsChecked: true });
  } else if (link.kind === "prusalink" && link.getJson) {
    const job = (await link.getJson("/api/v1/job")) as { file?: { refs?: { thumbnail?: unknown } } } | null;
    let details = parsePrusaJob(job);
    const thumb = typeof job?.file?.refs?.thumbnail === "string" ? job.file.refs.thumbnail : null;
    if (details && thumb) details = { ...details, raw: { ...details.raw, thumbnail: thumb } };
    // PrusaLink's job rarely carries the file's metadata; the file itself does.
    const download = details?.filaments?.length ? null : prusaDownloadPath(job);
    if (download) {
      const fromFile = await prusaFileDetails(link, download, details?.file ?? "");
      if (fromFile) details = { ...fromFile, file: details?.file, raw: { ...details?.raw, download, file: fromFile.raw } };
    }
    if (details) await applyDetails(run, details, thumb ? { prusaThumb: thumb } : {});
  } else if (link.kind === "bambu" && run.source === "printer") {
    const [printer] = await db.select({ host: printers.host, accessCode: printers.accessCode }).from(printers).where(eq(printers.id, run.printerId));
    if (!printer?.host || !printer.accessCode) return;
    const details = await bambuSliceInfo(printer.host, printer.accessCode, String(run.reported.subtask ?? run.name));
    if (details) await applyDetails(run, details);
  }
}

/** Klipper's history knows how much filament a print really pulled. */
async function enrichClose(run: PrintRun, printerId: string) {
  const link = getLink(printerId);
  if (link?.kind !== "moonraker" || !link.getJson) return;
  const [fresh] = await db.select().from(printRuns).where(eq(printRuns.id, run.id));
  const file = typeof fresh?.reported.moonrakerFile === "string" ? fresh.reported.moonrakerFile : null;
  if (!fresh || !file) return;
  await new Promise((r) => setTimeout(r, HISTORY_DELAY_MS));
  const raw = (fresh.reported.details ?? {}) as Record<string, unknown>;
  const weightTotal = typeof raw.filament_weight_total === "number" ? raw.filament_weight_total : null;
  const lengthTotal = typeof raw.filament_total === "number" ? raw.filament_total : null;
  const { grams, usedMm } = gramsFromHistory(await link.getJson("/server/history/list?limit=5"), file, { weightTotal, lengthTotal });
  if (usedMm === null) return;
  await db
    .update(printRuns)
    .set({ gramsUsed: grams, reported: sql`${printRuns.reported} || ${JSON.stringify({ filamentUsedMm: usedMm })}::jsonb` })
    .where(eq(printRuns.id, run.id));
  announce("history");
}

/**
 * Outside Klipper prints recorded before the slots a print used were read listed every filament
 * set up in the slicer. Read their files again, once; a file no longer on the printer is left as it is.
 */
async function repairMoonrakerRuns() {
  const rows = await db
    .select()
    .from(printRuns)
    .where(and(eq(printRuns.source, "printer"), isNotNull(printRuns.endedAt), sql`${printRuns.reported} ? 'moonrakerFile'`, sql`not (${printRuns.reported} ? 'slotsChecked')`));
  let fixed = 0;
  for (const run of rows) {
    const link = getLink(run.printerId);
    if (link?.kind !== "moonraker" || !link.getJson || link.state.connection !== "online") continue;
    const file = String(run.reported.moonrakerFile);
    const details = parseMoonrakerMetadata(await link.getJson(`/server/files/metadata?filename=${encodeURIComponent(file)}`));
    if (details?.filaments?.length) {
      await db
        .update(printRuns)
        .set({ filaments: details.filaments, gramsEstimated: details.gramsEstimated ?? run.gramsEstimated, reported: sql`${printRuns.reported} || ${JSON.stringify({ details: details.raw, slotsChecked: true })}::jsonb` })
        .where(eq(printRuns.id, run.id));
      fixed++;
    } else {
      await db.update(printRuns).set({ reported: sql`${printRuns.reported} || '{"slotsChecked":true}'::jsonb` }).where(eq(printRuns.id, run.id));
    }
  }
  if (fixed) {
    announce("history");
    console.log(`[history] read the filaments of ${fixed} earlier printer prints again`);
  }
}

/** A PrusaLink file's head, parsed: .bgcode's metadata block, or a plain G-code's tail. */
async function prusaFileDetails(link: { getBytes?(path: string, bytes: number, fromEnd?: boolean): Promise<Uint8Array | null> }, download: string, name: string): Promise<RunDetails | null> {
  if (!link.getBytes) return null;
  const binary = /\.bgc(ode)?$/i.test(download) || /\.bgcode$/i.test(name);
  const bytes = binary ? await link.getBytes(download, 4096) : await link.getBytes(download, 48 * 1024, true);
  return bytes ? (binary ? parseBgcodeHead(bytes) : parseGcodeTail(Buffer.from(bytes).toString("utf8"))) : null;
}

/**
 * Outside Prusa prints recorded before the file itself was read have no filament. Find each one's
 * file in the folder it was printed from (by the name it was sent with) and read it, once.
 */
async function repairPrusaRuns() {
  const rows = await db
    .select()
    .from(printRuns)
    .where(and(eq(printRuns.source, "printer"), isNotNull(printRuns.endedAt), sql`${printRuns.filaments} = '[]'::jsonb`, sql`not (${printRuns.reported} ? 'fileChecked')`));
  let fixed = 0;
  for (const run of rows) {
    const link = getLink(run.printerId);
    if (link?.kind !== "prusalink" || !link.getJson || link.state.connection !== "online") continue;
    const raw = (run.reported.details ?? {}) as Record<string, unknown>;
    const folder = typeof raw.file === "string" ? raw.file : null;
    const listing = folder ? ((await link.getJson(`/api/v1/files${folder.split("/").map(encodeURIComponent).join("/")}`)) as { children?: Array<Record<string, any>> } | null) : null;
    const entry = listing?.children?.find((c) => c.display_name === run.file || c.display_name === run.name);
    const download = typeof entry?.refs?.download === "string" ? (entry.refs.download as string) : null;
    const details = download ? await prusaFileDetails(link, download, String(entry!.display_name)) : null;
    if (details?.filaments?.length) {
      await db
        .update(printRuns)
        .set({ filaments: details.filaments, gramsEstimated: details.gramsEstimated ?? run.gramsEstimated, reported: sql`${printRuns.reported} || ${JSON.stringify({ download, file: details.raw, fileChecked: true })}::jsonb` })
        .where(eq(printRuns.id, run.id));
      fixed++;
    } else if (listing) {
      // It answered, and the file is gone or says nothing: do not ask again.
      await db.update(printRuns).set({ reported: sql`${printRuns.reported} || '{"fileChecked":true}'::jsonb` }).where(eq(printRuns.id, run.id));
    }
  }
  if (fixed) {
    announce("history");
    console.log(`[history] read the filament of ${fixed} earlier Prusa prints from their files`);
  }
}

/** The portal's own past prints, once, the first time there is a history table to put them in. */
async function backfillOnce() {
  const [any] = await db.select({ id: printRuns.id }).from(printRuns).limit(1);
  if (any) return;
  const old = await db
    .select()
    .from(plates)
    .where(and(inArray(plates.status, ["printed", "failed", "cancelled"]), isNotNull(plates.sentAt)));
  if (!old.length) return;
  await db.insert(printRuns).values(
    old.map((p) => {
      const ended = endedOf(p.status, p.printError) ?? "failed";
      return {
        printerId: p.printerId,
        plateId: p.id,
        source: "portal" as const,
        name: p.name,
        file: p.taskName,
        status: ended,
        percent: ended === "printed" ? 100 : null,
        filaments: [{ type: p.material, colourHex: p.colourHex.toLowerCase(), grams: p.grams }],
        gramsEstimated: p.grams,
        error: ended === "failed" ? p.printError : null,
        reported: { subtask: p.taskName, backfilled: true },
        startedAt: p.sentAt!,
        endedAt: p.finishedAt ?? p.updatedAt,
      };
    }),
  );
  console.log(`[history] added ${old.length} earlier portal prints`);
}
