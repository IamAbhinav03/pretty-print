import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

/**
 * Bambu Studio presets come in chains: a preset names its parent in
 * `inherits` and pulls template fragments (start G-code, per-variant arrays)
 * in with `include`. The CLI only accepts *complete* presets, so this module
 * resolves a preset by name — system ones from the bundled BBL profiles, the
 * owner's own from /presets — and writes the merged result to disk.
 *
 * Merge order, weakest first: parent chain → included templates → own keys.
 */

const SYSTEM_ROOT = process.env.BBL_PROFILES ?? "/opt/bambu-studio/resources/profiles";
const USER_ROOT = process.env.USER_PRESETS ?? "/presets";
const CACHE_DIR = path.join(process.env.DATA_DIR ?? "/data", "cache", "presets");
const VENDOR = "BBL";

/** The printer models this portal drives. */
export const PRINTER_MODELS = ["Bambu Lab H2C", "Bambu Lab P2S"];

const KINDS = ["machine", "process", "filament"];

let index;

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function asList(value) {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

/** name → { file, origin } for every system and user preset. */
function buildIndex() {
  const byName = new Map();
  const vendor = readJson(path.join(SYSTEM_ROOT, `${VENDOR}.json`));
  for (const list of ["machine_model_list", "machine_list", "process_list", "filament_list"]) {
    for (const entry of vendor[list] ?? []) {
      byName.set(entry.name, { file: path.join(SYSTEM_ROOT, VENDOR, entry.sub_path), origin: "system" });
    }
  }
  for (const kind of KINDS) {
    const dir = path.join(USER_ROOT, kind);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith(".json")) continue;
      const full = path.join(dir, file);
      const { name } = readJson(full);
      // A user preset of the same name shadows the system one, as in the app.
      if (name) byName.set(name, { file: full, origin: "user", kind });
    }
  }
  return byName;
}

function getIndex() {
  index ??= buildIndex();
  return index;
}

/** Forget the index, e.g. after presets on disk changed. */
export function reloadPresets() {
  index = undefined;
}

/** The merged, standalone config for a preset name. */
export function resolvePreset(name, seen = new Set()) {
  if (seen.has(name)) throw new Error(`Preset inheritance loops at "${name}"`);
  const entry = getIndex().get(name);
  if (!entry) throw new Error(`Unknown preset "${name}"`);
  const chain = new Set(seen).add(name);

  const own = readJson(entry.file);
  const base = own.inherits ? resolvePreset(own.inherits, chain) : {};
  let included = {};
  for (const template of asList(own.include)) {
    included = { ...included, ...resolvePreset(template, chain) };
  }

  const merged = { ...base, ...included, ...own };
  delete merged.inherits;
  delete merged.include;
  // Bambu Studio saves user presets without `type` — it knows the kind from
  // the folder. The CLI does not, and refuses a file with no type.
  if (!merged.type && entry.kind) merged.type = entry.kind;
  return merged;
}

/**
 * Write the resolved preset where the CLI can read it and return the path.
 * Named by a digest of the content, so an unchanged preset is written once.
 */
export function materializePreset(name, overrides = {}) {
  const config = { ...resolvePreset(name), ...overrides };
  const body = JSON.stringify(config, null, 2);
  const digest = crypto.createHash("sha256").update(body).digest("hex").slice(0, 16);
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const file = path.join(CACHE_DIR, `${digest}.json`);
  if (!fs.existsSync(file)) fs.writeFileSync(file, body);
  return file;
}

function summary(name, entry) {
  const config = resolvePreset(name);
  return {
    name,
    origin: entry.origin,
    type: config.type,
    printerModel: config.printer_model,
    nozzle: asList(config.nozzle_diameter)[0],
    compatiblePrinters: asList(config.compatible_printers),
    filamentType: asList(config.filament_type)[0],
    filamentColour: asList(config.default_filament_colour)[0] || undefined,
    layerHeight: config.layer_height,
    defaultProcess: config.default_print_profile,
    defaultFilament: asList(config.default_filament_profile)[0],
  };
}

/**
 * Every instantiable preset for the portal's printers: machines of those
 * models, and processes and filaments compatible with at least one of them.
 */
export function listPresets() {
  const machines = [];
  const processes = [];
  const filaments = [];
  const machineNames = new Set();

  for (const [name, entry] of getIndex()) {
    let own;
    try {
      own = readJson(entry.file);
    } catch {
      continue;
    }
    if (own.instantiation === "false") continue;
    if (entry.origin === "system" && own.instantiation !== "true") continue;
    const type = own.type ?? entry.kind;
    if (type !== "machine") continue;
    const resolved = summary(name, entry);
    if (PRINTER_MODELS.includes(resolved.printerModel)) {
      machines.push(resolved);
      machineNames.add(name);
    }
  }

  for (const [name, entry] of getIndex()) {
    let own;
    try {
      own = readJson(entry.file);
    } catch {
      continue;
    }
    const type = own.type ?? entry.kind;
    if (type !== "process" && type !== "filament") continue;
    if (own.instantiation === "false") continue;
    if (entry.origin === "system" && own.instantiation !== "true") continue;
    let resolved;
    try {
      resolved = summary(name, entry);
    } catch {
      continue;
    }
    const fits = resolved.compatiblePrinters.some((p) => machineNames.has(p));
    if (!fits) continue;
    (type === "process" ? processes : filaments).push(resolved);
  }

  const byName = (a, b) => a.name.localeCompare(b.name);
  return {
    machines: machines.sort(byName),
    processes: processes.sort(byName),
    filaments: filaments.sort(byName),
  };
}
