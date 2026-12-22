import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

import { runCli, cliVersion } from "./cli.js";
import { listPresets, materializePreset, reloadPresets } from "./presets.js";
import { readSliceInfo } from "./threemf.js";
import { readCanonicalMesh, toBinaryStl, writePlate3mf } from "./mesh.js";

const PORT = Number(process.env.PORT ?? 4000);
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? "/data");
// Uploaded models live on their own volume; the app names them "models/<id>.<ext>".
const MODELS_DIR = path.resolve(process.env.MODELS_DIR ?? "/models");
const MODELS_PREFIX = "models/";
const WORK_DIR = path.join(DATA_DIR, "work");

/** Defaults for the quick estimate a member sees right after uploading. */
const ESTIMATE_DEFAULTS = {
  machine: process.env.ESTIMATE_MACHINE ?? "Bambu Lab P2S 0.4 nozzle",
  process: process.env.ESTIMATE_PROCESS ?? "0.20mm Standard @BBL P2S",
  filament: process.env.ESTIMATE_FILAMENT ?? "Bambu PLA Basic @BBL P2S",
  // The plate decides which filaments validate: Cool Plate refuses PETG.
  bedType: process.env.ESTIMATE_BED ?? "Textured PEI Plate",
};

/**
 * One slice at a time. Slicing is CPU-bound and, on an Apple Silicon host,
 * emulated — running two at once makes both slower than running them in turn.
 */
let tail = Promise.resolve();
let waiting = 0;
function enqueue(task) {
  waiting += 1;
  const run = tail.then(task, task).finally(() => {
    waiting -= 1;
  });
  tail = run.catch(() => {});
  return run;
}

/**
 * A path inside DATA_DIR, or inside MODELS_DIR for "models/…" paths, or an
 * error — never anywhere else on disk.
 */
function dataPath(relative) {
  const rel = String(relative ?? "");
  const [root, rest] = rel.startsWith(MODELS_PREFIX) ? [MODELS_DIR, rel.slice(MODELS_PREFIX.length)] : [DATA_DIR, rel];
  const full = path.resolve(root, rest);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw Object.assign(new Error("Path escapes the data directory"), { status: 400 });
  }
  return full;
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

/**
 * The CLI's own report of a run (outputdir/result.json): return code, error
 * string, and per plate the filament use, feature times and object boxes.
 */
function readResult(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, "result.json"), "utf8"));
  } catch {
    return null;
  }
}

/** The CLI's last meaningful lines, for an error a person can act on. */
function lastLines(output, n = 12) {
  return output.split("\n").filter(Boolean).slice(-n).join("\n");
}

/**
 * Slice one model with the estimate presets and report grams and time.
 * The model is sliced as uploaded (no auto-orient), so the number matches
 * what the member is looking at.
 */
async function estimate({ file, machine, process: proc, filament, bedType }) {
  const input = dataPath(file);
  if (!fs.existsSync(input)) throw Object.assign(new Error("Model file not found"), { status: 404 });

  const presets = {
    machine: machine ?? ESTIMATE_DEFAULTS.machine,
    process: proc ?? ESTIMATE_DEFAULTS.process,
    filament: filament ?? ESTIMATE_DEFAULTS.filament,
    bedType: bedType ?? ESTIMATE_DEFAULTS.bedType,
  };
  const work = path.join(WORK_DIR, `estimate-${crypto.randomUUID()}`);
  fs.mkdirSync(work, { recursive: true });

  try {
    const args = [
      "--debug", "2",
      "--arrange", "1",
      "--ensure-on-bed",
      "--load-settings", `${materializePreset(presets.machine)};${materializePreset(presets.process)}`,
      "--load-filaments", materializePreset(presets.filament),
      "--curr-bed-type", presets.bedType,
      "--slice", "0",
      "--outputdir", work,
      "--export-3mf", "estimate.3mf",
      input,
    ];
    const run = await runCli(args, { cwd: work, timeoutMs: 10 * 60_000 });
    const out = path.join(work, "estimate.3mf");
    if (run.code !== 0 || !fs.existsSync(out)) {
      throw Object.assign(new Error(`Slicer exited with ${run.code ?? run.signal}`), {
        status: 422,
        detail: lastLines(run.output),
      });
    }
    const info = readSliceInfo(out);
    const plate = info?.plates?.[0];
    const result = readResult(work);
    const sliced = result?.sliced_plates?.[0];
    return {
      presets,
      grams: plate?.grams ?? null,
      seconds: plate?.seconds ?? null,
      filaments: plate?.filaments ?? [],
      warnings: plate?.warnings ?? [],
      objects: (sliced?.objects ?? []).map((o) => ({
        name: o.name,
        size: o.bbox ? { x: o.bbox.width, y: o.bbox.depth, z: o.bbox.height } : null,
      })),
      supportUsed: plate?.supportUsed ?? false,
      sliceMs: run.ms,
    };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/**
 * The canonical mesh of a model as binary STL: the triangle order support
 * painting is indexed by. Cached next to the data, since uploads never change.
 */
function canonicalStl(file) {
  const input = dataPath(file);
  if (!fs.existsSync(input)) throw Object.assign(new Error("Model file not found"), { status: 404 });
  const cacheDir = path.join(DATA_DIR, "cache", "mesh");
  // Bump the suffix whenever readCanonicalMesh changes, or old paint indices go stale.
  const cached = path.join(cacheDir, `${crypto.createHash("sha1").update(`${file}:canonical-v2`).digest("hex").slice(0, 20)}.stl`);
  if (fs.existsSync(cached) && fs.statSync(cached).mtimeMs >= fs.statSync(input).mtimeMs) return fs.readFileSync(cached);
  const stl = toBinaryStl(readCanonicalMesh(input));
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(cached, stl);
  return stl;
}

const OUTPUT_RE = /^plates\/[\w.-]+\.3mf$/;

/**
 * Slice a plate: several models, each with its painted supports and a
 * filament slot; one printer, one process with the admin's overrides, the
 * filaments loaded in the AMS.
 *
 * An object says where its copies go in one of two ways:
 *   transforms  one matrix per copy: every copy prints exactly there;
 *   transform   one matrix and a copy count: the slicer spreads them out
 *               (plates made before copies had their own spots).
 *
 * Writes the sliced 3MF (G-code inside, what the printer is sent) to
 * `output` under the data dir and reports what the slicer predicted.
 */
async function slicePlate(body) {
  const objects = Array.isArray(body.objects) ? body.objects : [];
  if (objects.length === 0) throw Object.assign(new Error("Nothing to slice"), { status: 400 });
  if (!body.machine || !body.process) throw Object.assign(new Error("machine and process are required"), { status: 400 });
  const filaments = Array.isArray(body.filaments) && body.filaments.length ? body.filaments : [ESTIMATE_DEFAULTS.filament];
  const output = String(body.output ?? `plates/${crypto.randomUUID()}.3mf`);
  if (!OUTPUT_RE.test(output)) throw Object.assign(new Error("output must be plates/<name>.3mf"), { status: 400 });
  const arrange = body.arrange !== false;

  const work = path.join(WORK_DIR, `slice-${crypto.randomUUID()}`);
  fs.mkdirSync(work, { recursive: true });
  try {
    const spots = objects.map((o) => (Array.isArray(o.transforms) && o.transforms.length ? o.transforms : null));
    const copies = objects.map((o, i) => (spots[i] ? spots[i].length : Math.max(1, Math.min(50, Number(o.copies) || 1))));
    // Copies stacked on one spot have to be spread out, whatever the caller asked.
    const spread = arrange || copies.some((c, i) => c > 1 && !spots[i]);
    const slots = objects.map((o) => Math.max(1, Math.min(filaments.length, Number(o.filament) || 1)));
    const overrides = body.overrides && typeof body.overrides === "object" ? body.overrides : {};

    const plateObjects = objects.flatMap((o, i) => {
      const input = dataPath(o.file);
      if (!fs.existsSync(input)) throw Object.assign(new Error(`Model ${i + 1} not found`), { status: 404 });
      const mesh = readCanonicalMesh(input);
      return Array.from({ length: copies[i] }, (_, k) => ({
        mesh,
        name: copies[i] > 1 ? `${o.name ?? `object ${i + 1}`} (${k + 1})` : o.name,
        transform: spots[i] ? spots[i][k] : o.transform,
        paint: o.paint,
        filament: slots[i],
      }));
    });
    const input = path.join(work, "plate-input.3mf");
    fs.writeFileSync(input, writePlate3mf(plateObjects));

    const args = [
      "--debug", "2",
      "--arrange", spread ? "1" : "0",
      "--ensure-on-bed",
      "--load-settings", `${materializePreset(body.machine)};${materializePreset(body.process, overrides)}`,
      "--load-filaments", filaments.map((f) => materializePreset(f)).join(";"),
      "--curr-bed-type", body.bedType ?? ESTIMATE_DEFAULTS.bedType,
      "--slice", "0",
      "--outputdir", work,
      "--export-3mf", "plate.3mf",
    ];
    if (new Set(slots).size > 1) args.push("--allow-multicolor-oneplate");
    args.push(input);

    const run = await runCli(args, { cwd: work, timeoutMs: 30 * 60_000 });
    const out = path.join(work, "plate.3mf");
    if (run.code !== 0 || !fs.existsSync(out)) {
      const result = readResult(work);
      throw Object.assign(new Error(result?.error_string || `Slicer exited with ${run.code ?? run.signal}`), {
        status: 422,
        detail: lastLines(run.output),
      });
    }
    const target = dataPath(output);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(out, target);
    if (process.getuid?.() === 0) fs.chownSync(target, Number(process.env.APP_UID ?? 1001), Number(process.env.APP_UID ?? 1001));

    const info = readSliceInfo(out);
    const result = readResult(work);
    const plates = info?.plates ?? [];
    return {
      output,
      bytes: fs.statSync(target).size,
      plates: plates.length,
      grams: plates.reduce((g, p) => g + (p.grams || 0), 0),
      seconds: plates.reduce((s, p) => s + (p.seconds || 0), 0),
      filaments: plates[0]?.filaments ?? [],
      supportUsed: plates.some((p) => p.supportUsed),
      warnings: plates.flatMap((p) => p.warnings),
      objects: (result?.sliced_plates ?? []).flatMap((p) =>
        (p.objects ?? []).map((o) => ({
          name: o.name,
          plate: p.id,
          size: o.bbox ? { x: o.bbox.width, y: o.bbox.depth, z: o.bbox.height } : null,
          // Where it really landed, to check against where it was put.
          bbox: o.bbox ?? null,
        })),
      ),
      sliceMs: run.ms,
    };
  } finally {
    if (!process.env.KEEP_WORK) fs.rmSync(work, { recursive: true, force: true });
  }
}

let versionCache;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://slicer");
  try {
    if (req.method === "GET" && url.pathname === "/health") {
      versionCache ??= await cliVersion();
      return send(res, 200, { ok: Boolean(versionCache), version: versionCache, queued: waiting });
    }
    if (req.method === "GET" && url.pathname === "/presets") {
      if (url.searchParams.has("reload")) reloadPresets();
      return send(res, 200, listPresets());
    }
    if (req.method === "POST" && url.pathname === "/estimate") {
      const body = await readBody(req);
      const result = await enqueue(() => estimate(body));
      return send(res, 200, result);
    }
    if (req.method === "POST" && url.pathname === "/mesh") {
      const body = await readBody(req);
      const stl = canonicalStl(body.file);
      res.writeHead(200, { "content-type": "application/octet-stream", "content-length": stl.length });
      return res.end(stl);
    }
    if (req.method === "POST" && url.pathname === "/slice") {
      const body = await readBody(req);
      const result = await enqueue(() => slicePlate(body));
      return send(res, 200, result);
    }
    return send(res, 404, { error: "Not found" });
  } catch (error) {
    const status = error.status ?? 500;
    console.error(`[slicer] ${req.method} ${url.pathname}:`, error.message, error.detail ?? "");
    return send(res, status, { error: error.message, detail: error.detail });
  }
});

/**
 * The web app runs as an unprivileged user (uid 1001) and writes uploads to
 * this shared volume; whichever container creates the volume first decides
 * who owns it. This one runs as root, so it settles that at start-up.
 */
function prepareDataDir() {
  const appUid = Number(process.env.APP_UID ?? 1001);
  for (const dir of [DATA_DIR, path.join(DATA_DIR, "plates"), MODELS_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
    if (process.getuid?.() === 0) fs.chownSync(dir, appUid, appUid);
  }
  fs.mkdirSync(WORK_DIR, { recursive: true });
}

server.listen(PORT, () => {
  prepareDataDir();
  console.log(`[slicer] listening on :${PORT}, data in ${DATA_DIR}, models in ${MODELS_DIR}`);
});
