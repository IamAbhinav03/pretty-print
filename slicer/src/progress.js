/**
 * How far a slice has got, read from what the Bambu Studio CLI prints.
 *
 * At `--debug 4` the CLI logs every step of Print::process through its
 * default status callback, as
 *
 *   [debug] [BambuStudio.cpp:464 default_status_callback] percent=35, warning_step=-1, message=Generating infill toolpath, message_type=0
 *
 * and then "Generating G-code: layer N" once per layer (from several
 * threads, so not in order). Those are real numbers, and they are what this
 * reads. Before the callback starts (reading the files, arranging) and after
 * the G-code is written (packing the 3MF) there are only info lines, which
 * set a few fixed points.
 *
 * If a future CLI stops printing them, the percentage is estimated instead:
 * time so far against the time this many triangles took before, never past
 * 95% until the slice is really done.
 */

/** Where the status callback stops and the per-layer G-code lines take over. */
const GCODE_FROM = 80;
const GCODE_TO = 95;
/** An estimate never says more than this before the slice has finished. */
export const ESTIMATE_CAP = 95;

/** Bambu's words, in plain ones. Anything else is shown as Bambu says it. */
const WORDS = [
  [/^slicing mesh/i, "Cutting it into layers"],
  [/^generating walls|^generating perimeters/i, "Drawing the walls"],
  [/^generating infill regions|^preparing infill/i, "Finding the infill"],
  [/^generating infill toolpath|^infilling layers/i, "Planning the infill"],
  [/^checking support necessity/i, "Checking for overhangs"],
  [/^generating support|^support material/i, "Building supports"],
  [/^detect overhangs/i, "Checking overhangs"],
  [/^generating skirt|^generating brim/i, "Adding the brim"],
  [/^optimizing toolpath/i, "Tidying the toolpath"],
  [/^generating g-code|^exporting g-code/i, "Writing the G-code"],
  [/^generating wipe tower|^prime tower/i, "Building the prime tower"],
];

export function plainStage(message) {
  const text = String(message ?? "").trim();
  for (const [re, words] of WORDS) if (re.test(text)) return words;
  return text || null;
}

const STATUS_RE = /default_status_callback\]\s*percent=(-?\d+).*?\bmessage=(.*?)(?:,\s*message_type=-?\d+)?\s*$/;
const LAYER_RE = /Generating G-code: layer (\d+)/;
const LAYERS_RE = /slice_volumes_inner\]\s*\d+ volumes?, (\d+) layers/;

/** The fixed points the info lines give, before and after the status callback. */
const MILESTONES = [
  [/Will start to read model file/, 1, "Reading the models"],
  [/load setting file|loaded machine config/, 2, "Loading the settings"],
  [/start \d+ th arranging|process transform arrange/, 3, "Laying it out"],
  [/start Print::process/, 4, "Cutting it into layers"],
  [/Exporting G-code finished|export_gcode finished/, 96, "Packing the file"],
  [/will export 3mf/, 97, "Packing the file"],
  [/Project exported/, 99, "Almost there"],
];

/**
 * One line of CLI output → what it says about progress, or null.
 * `{ percent, stage }` from the status callback and milestones,
 * `{ layer }` from the per-layer lines, `{ layers }` from the slicing count.
 */
export function readLine(line) {
  const text = String(line);
  const status = STATUS_RE.exec(text);
  if (status) {
    const message = status[2].trim();
    const layer = LAYER_RE.exec(message);
    if (layer) return { layer: Number(layer[1]) };
    const percent = Number(status[1]);
    // -1 carries a warning, not a step.
    return percent < 0 ? null : { percent, stage: plainStage(message) };
  }
  const layers = LAYERS_RE.exec(text);
  if (layers) return { layers: Number(layers[1]) };
  for (const [re, percent, stage] of MILESTONES) if (re.test(text)) return { percent, stage, milestone: true };
  return null;
}

/**
 * Follow one slice. `expectedMs` is how long it should take, for the
 * estimate when the CLI says nothing; `now` is injectable for tests.
 */
export function createProgress({ expectedMs = 30_000, now = Date.now } = {}) {
  const startedAt = now();
  let percent = 0;
  let stage = "Getting ready";
  let heard = false;
  let layers = 0;
  let topLayer = 0;
  let done = false;
  let shown = 0;

  return {
    /** Feed one line of output. */
    feed(line) {
      const read = readLine(line);
      if (!read) return;
      if (read.layers != null) {
        layers = Math.max(layers, read.layers);
        return;
      }
      if (read.layer != null) {
        heard = true;
        topLayer = Math.max(topLayer, read.layer);
        const share = layers > 0 ? Math.min(1, topLayer / layers) : 0;
        percent = Math.max(percent, GCODE_FROM + share * (GCODE_TO - GCODE_FROM));
        stage = layers > 0 ? `Writing the G-code, layer ${Math.min(topLayer, layers)} of ${layers}` : "Writing the G-code";
        return;
      }
      if (!read.milestone) heard = true;
      // Steps can report a hair lower than the one before (71, then 70); the bar never goes back.
      if (read.percent >= percent) {
        percent = read.percent;
        if (read.stage) stage = read.stage;
      }
    },
    finish() {
      done = true;
      percent = 100;
      stage = "Done";
    },
    /**
     * Where it is now. `real` says whether the CLI reported it or it is
     * estimated. What it says never goes down, not even when the first real
     * number is lower than the estimate before it.
     */
    snapshot() {
      const elapsed = now() - startedAt;
      if (done) return { percent: 100, stage, real: heard, elapsedMs: elapsed };
      const said = heard ? Math.min(99, Math.round(percent)) : Math.max(Math.round(percent), estimatePercent(elapsed, expectedMs));
      shown = Math.max(shown, said);
      return { percent: shown, stage, real: heard, elapsedMs: elapsed };
    },
  };
}

/** Time so far against the time expected, never past the cap. */
export function estimatePercent(elapsedMs, expectedMs) {
  if (!(expectedMs > 0)) return 0;
  return Math.min(ESTIMATE_CAP, Math.round((100 * Math.max(0, elapsedMs)) / expectedMs));
}

/**
 * How long slices take, learned from the ones that finished: a fixed start-up
 * cost plus time per triangle, smoothed so one odd run does not swing it.
 */
export function createTiming({ baseMs = 1500, perTriangleMs = 0.02 } = {}) {
  let perTriangle = perTriangleMs;
  return {
    expect: (triangles) => baseMs + perTriangle * Math.max(0, triangles),
    learn(triangles, ms) {
      if (!(triangles > 0) || !(ms > 0)) return;
      const seen = Math.max(0, ms - baseMs) / triangles;
      perTriangle = perTriangle * 0.6 + seen * 0.4;
    },
    get perTriangleMs() {
      return perTriangle;
    },
  };
}
