import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

import { runCli, cliVersion } from "./cli.js";
import { listPresets, materializePreset, reloadPresets } from "./presets.js";
import { readSliceInfo } from "./threemf.js";

const PORT = Number(process.env.PORT ?? 4000);
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? "/data");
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

/** A path inside DATA_DIR, or an error — never anywhere else on disk. */
function dataPath(relative) {
  const full = path.resolve(DATA_DIR, String(relative ?? ""));
  if (full !== DATA_DIR && !full.startsWith(DATA_DIR + path.sep)) {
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
  for (const dir of [DATA_DIR, path.join(DATA_DIR, "uploads"), path.join(DATA_DIR, "plates")]) {
    fs.mkdirSync(dir, { recursive: true });
    if (process.getuid?.() === 0) fs.chownSync(dir, appUid, appUid);
  }
  fs.mkdirSync(WORK_DIR, { recursive: true });
}

server.listen(PORT, () => {
  prepareDataDir();
  console.log(`[slicer] listening on :${PORT}, data in ${DATA_DIR}`);
});
